/*
 * Builds the Arrow Sensors Junior static site into build/.
 *
 * The prebuilt standalone editor (scratch-gui dist/scratch-gui-standalone.js) is NOT re-bundled. It is a
 * self-contained webpack library (global `GUI`) whose own runtime loads its lazy chunks (chunks/...) and
 * assets (static/...) relative to its own script URL (publicPath 'auto'). Re-bundling it would move that
 * base into our chunks/ folder and break those requests. So we copy the dist folder as is (same relative
 * layout), publish the standalone entry under a content-hashed name at the site root, load it with a script
 * tag, and bundle only our small app (chunks/app.<hash>.js) against the `GUI` global.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const {sources} = require('webpack');

const guiDist = path.resolve(__dirname, '../scratch-gui/dist');
const guiEntry = path.join(guiDist, 'scratch-gui-standalone.js');
// static set-up page (copied to the build root as is, no bundling)
const setupPage = path.resolve(__dirname, 'src/micropython-setup.html');

if (!fs.existsSync(guiEntry)) {
    throw new Error(`Missing ${guiEntry}. Build @scratch/scratch-gui first (root npm run build builds it before this workspace).`);
}

const guiHash = crypto.createHash('md5').update(fs.readFileSync(guiEntry)).digest('hex').slice(0, 12);
const guiFileName = `scratch-gui-standalone.${guiHash}.js`;

// dist entries that must not be published
const skipTop = new Set(['types', 'scratch-gui.js', 'scratch-gui-standalone.js', 'libraries']);
// micro:bit firmware image: the micro:bit extension is removed, nothing references it
// (a stale copy can linger in dist from earlier builds).
const skipExt = ['.map', '.hex'];

// scratch-parser JSON-schema $id values are identifiers, never fetched; their references are relative,
// so a consistent host swap keeps validation working and keeps the old host out of the bundle.
const schemaIdFrom = 'https://scratch.mit.edu/';
const schemaIdTo = 'https://arrowcircuits.com/schemas/';

const walk = (dir, rel, out) => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const childRel = rel ? `${rel}/${entry.name}` : entry.name;
        if (!rel && skipTop.has(entry.name)) continue;
        if (entry.isDirectory()) {
            walk(path.join(dir, entry.name), childRel, out);
        } else if (!skipExt.some(ext => entry.name.endsWith(ext)) && !entry.name.startsWith('scratch-gui.js')) {
            out.push(childRel);
        }
    }
    return out;
};

class CopyGuiDistPlugin {
    apply (compiler) {
        compiler.hooks.thisCompilation.tap('CopyGuiDistPlugin', compilation => {
            compilation.hooks.processAssets.tap(
                {name: 'CopyGuiDistPlugin', stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL},
                () => {
                    compilation.emitAsset(guiFileName, new sources.RawSource(fs.readFileSync(guiEntry, 'utf8').split(schemaIdFrom).join(schemaIdTo)));
                    compilation.emitAsset('micropython-setup.html', new sources.RawSource(fs.readFileSync(setupPage)));
                    for (const rel of walk(guiDist, '', [])) {
                        compilation.emitAsset(rel, new sources.RawSource(fs.readFileSync(path.join(guiDist, rel))));
                    }
                }
            );
        });
    }
}

module.exports = {
    mode: 'production',
    target: 'web',
    devtool: 'source-map',
    entry: {
        app: path.resolve(__dirname, 'src/index.js'),
        // tutorial.html: one tutorial deck outside the editor (the editor's pop-out opens it)
        tutorial: path.resolve(__dirname, 'src/tutorial.js')
    },
    output: {
        path: path.resolve(__dirname, 'build'),
        filename: 'chunks/[name].[contenthash].js',
        chunkFilename: 'chunks/[name].[contenthash].js',
        publicPath: '',
        assetModuleFilename: 'static/tutorial/[name].[hash][ext]',
        clean: true
    },
    externals: {
        '@scratch/scratch-gui/standalone': 'GUI'
    },
    module: {
        rules: [
            {test: /\.css$/, use: ['style-loader', 'css-loader']},
            {
                // the tutorial page reads the editor's deck list (JSX) from scratch-gui's source
                test: /\.jsx$/,
                include: path.resolve(__dirname, '../scratch-gui/src'),
                loader: 'babel-loader',
                options: {babelrc: false, configFile: false, presets: ['@babel/preset-env', '@babel/preset-react']}
            },
            {test: /\.(svg|png|jpe?g)$/, include: path.resolve(__dirname, '../scratch-gui/src'), type: 'asset'}
        ]
    },
    optimization: {splitChunks: false, runtimeChunk: false},
    performance: {hints: false},
    plugins: [
        new CopyGuiDistPlugin(),
        new HtmlWebpackPlugin({
            template: path.resolve(__dirname, 'src/index.html'),
            chunks: ['app'],
            filename: 'index.html',
            title: 'Arrow Sensors Junior',
            favicon: path.resolve(__dirname, 'src/favicon.svg'),
            inject: 'body',
            scriptLoading: 'blocking',
            templateParameters: {guiScript: guiFileName}
        }),
        new HtmlWebpackPlugin({
            template: path.resolve(__dirname, 'src/tutorial.html'),
            chunks: ['tutorial'],
            filename: 'tutorial.html',
            title: 'Arrow Sensors Junior tutorials',
            favicon: path.resolve(__dirname, 'src/favicon.svg'),
            inject: 'body',
            scriptLoading: 'blocking'
        })
    ]
};
