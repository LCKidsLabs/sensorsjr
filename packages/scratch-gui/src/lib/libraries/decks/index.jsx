import React from 'react';
import {FormattedMessage} from 'react-intl';

// Arrow Sensors tutorial decks. Thumbnails carry no text (nothing to translate).
import thumbGetStarted from './arc-thumbnails/getStarted.png';
import thumbSensorsIntro from './arc-thumbnails/sensorsIntro.png';
import thumbButtonGame from './arc-thumbnails/buttonGame.png';

export const CATEGORIES = {
    gettingStarted: 'gettingStarted',
    basics: 'basics',
    intermediate: 'intermediate',
    prompts: 'prompts'
};

const getStarted = {
    name: (
        <FormattedMessage
            defaultMessage="Getting Started"
            description="Name for the 'Getting Started' how-to"
            id="arc.howtos.getStarted.name"
        />
    ),
    tags: [],
    category: CATEGORIES.gettingStarted,
    img: thumbGetStarted,
    urlId: 'getStarted',
    steps: [
        {
            title: (
                <FormattedMessage
                    defaultMessage="Drag a move block into the code area"
                    description="Step 1 title of the 'Getting Started' how-to"
                    id="arc.howtos.getStarted.step1"
                />
            ),
            image: 'getStartedMove'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Add a say block"
                    description="Step 2 title of the 'Getting Started' how-to"
                    id="arc.howtos.getStarted.step2"
                />
            ),
            image: 'getStartedSay'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Click the green flag to start"
                    description="Step 3 title of the 'Getting Started' how-to"
                    id="arc.howtos.getStarted.step3"
                />
            ),
            image: 'getStartedFlag'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Choose the Arrow or the Hippo from Choose a Sprite"
                    description="Step 4 title of the 'Getting Started' how-to"
                    id="arc.howtos.getStarted.step4"
                />
            ),
            image: 'getStartedSprite'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Make the spaceman wave"
                    description="Step 5 title of the 'Getting Started' how-to"
                    id="arc.howtos.getStarted.step5"
                />
            ),
            image: 'getStartedWave'
        }
    ]
};

const sensorsIntro = {
    name: (
        <FormattedMessage
            defaultMessage="Sensors: Read the Temperature"
            description="Name for the 'Sensors: Read the Temperature' how-to"
            id="arc.howtos.sensorsIntro.name"
        />
    ),
    tags: [],
    category: CATEGORIES.basics,
    img: thumbSensorsIntro,
    urlId: 'sensorsIntro',
    steps: [
        {
            title: (
                <FormattedMessage
                    defaultMessage="Add the Sensors extension"
                    description="Step 1 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step1"
                />
            ),
            image: 'sensorsIntroExtension'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Connect a board or the simulated board"
                    description="Step 2 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step2"
                />
            ),
            image: 'sensorsIntroConnect'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Make the Arrow say the temperature"
                    description="Step 3 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step3"
                />
            ),
            image: 'sensorsIntroSay'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Click the green flag"
                    description="Step 4 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step4"
                />
            ),
            image: 'sensorsIntroFlag'
        }
    ]
};

const buttonGame = {
    name: (
        <FormattedMessage
            defaultMessage="Button Game"
            description="Name for the 'Button Game' how-to"
            id="arc.howtos.buttonGame.name"
        />
    ),
    tags: [],
    category: CATEGORIES.basics,
    img: thumbButtonGame,
    urlId: 'buttonGame',
    steps: [
        {
            title: (
                <FormattedMessage
                    defaultMessage="Wire a button to a pin, or use the simulated button"
                    description="Step 1 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step1"
                />
            ),
            image: 'buttonGameWire'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="When the button is pressed, start the animation"
                    description="Step 2 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step2"
                />
            ),
            image: 'buttonGameStart'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Press it again to stop"
                    description="Step 3 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step3"
                />
            ),
            image: 'buttonGameStop'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Make the hippo dance"
                    description="Step 4 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step4"
                />
            ),
            image: 'buttonGameDance'
        }
    ]
};

// Not in the default export, so the picker (?tutorial=all) and ?tutorial=<urlId> do not see them yet.
export const arcHiddenDecks = {sensorsIntro, buttonGame};

export default {getStarted};
