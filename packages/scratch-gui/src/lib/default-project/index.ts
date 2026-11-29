import projectData from './project-data';
import {TranslatorFunction} from '../../gui-config';
import {EMPTY_COSTUME_ID, EMPTY_COSTUME_SVG, EMPTY_SOUND_ID, emptySoundWav} from '../empty-assets';

import beepWav from '!arraybuffer-loader!./105a3912842938bd11c7213942737619.wav?';
import backdrop from '!raw-loader!./828487a219b08b21fb7e60c049b28d64.svg?';
import costume1 from '!raw-loader!./38fc42858ba877b1a2edd5614264cbc7.svg?';


declare function require (path: 'fastestsmallesttextencoderdecoder'): {TextEncoder: typeof TextEncoder};

const defaultProject = (translator?: TranslatorFunction) => {
    let _TextEncoder: typeof TextEncoder;
    if (typeof TextEncoder === 'undefined') {
        _TextEncoder = require('fastestsmallesttextencoderdecoder').TextEncoder;
    } else {
        _TextEncoder = TextEncoder;
    }
    const encoder = new _TextEncoder();

    const projectJson = projectData(translator);
    return [{
        // TODO: This is weird - the ids are annotated by scratch-storage to be strigns, but
        //       this one is an int. May have implications on checking with `!` and in conditions,
        //       so leaving it as is for now.
        id: 0,
        assetType: 'Project',
        dataFormat: 'JSON',
        data: JSON.stringify(projectJson)
    }, {
        id: '105a3912842938bd11c7213942737619',
        assetType: 'Sound',
        dataFormat: 'WAV',
        data: new Uint8Array(beepWav)
    }, {
        id: '828487a219b08b21fb7e60c049b28d64',
        assetType: 'ImageVector',
        dataFormat: 'SVG',
        data: encoder.encode(backdrop)
    }, {
        id: '38fc42858ba877b1a2edd5614264cbc7',
        assetType: 'ImageVector',
        dataFormat: 'SVG',
        data: encoder.encode(costume1)
    }, {
        // What Paint (new sprite, costume or backdrop) starts from; see empty-assets.js.
        id: EMPTY_COSTUME_ID,
        assetType: 'ImageVector',
        dataFormat: 'SVG',
        data: encoder.encode(EMPTY_COSTUME_SVG)
    }, {
        id: EMPTY_SOUND_ID,
        assetType: 'Sound',
        dataFormat: 'WAV',
        data: emptySoundWav()
    }];
};

export default defaultProject;
