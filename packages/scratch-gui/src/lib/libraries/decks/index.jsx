import React from 'react';
import {FormattedMessage} from 'react-intl';

// Arrow Sensors Junior tutorial decks. Thumbnails carry no text (nothing to translate).
import thumbGetStarted from './arc-thumbnails/getStarted.png';
import thumbSensorsIntro from './arc-thumbnails/sensorsIntro.png';
import thumbButtonGame from './arc-thumbnails/buttonGame.png';
import thumbTrafficLight from './arc-thumbnails/trafficLight.png';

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
                    defaultMessage="Find the Sensors blocks"
                    description="Step 1 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step1"
                />
            ),
            image: 'sensorsIntroBlocks'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Connect a board, or choose Board > Use the simulated board"
                    description="Step 2 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step2"
                />
            ),
            image: 'sensorsIntroConnect'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Use forever and say to show the temperature in °C"
                    description="Step 3 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step3"
                />
            ),
            image: 'sensorsIntroSay'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Move the temperature slider on the simulated board"
                    description="Step 4 title of the 'Sensors: Read the Temperature' how-to"
                    id="arc.howtos.sensorsIntro.step4"
                />
            ),
            image: 'sensorsIntroSlider'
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
                    defaultMessage="Use the simulated Button GP15, or wire a real button between GP15 and GND"
                    description="Step 1 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step1"
                />
            ),
            image: 'buttonGameWire'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="When pin 15 becomes low, make the hippo dance (switch costume)"
                    description="Step 2 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step2"
                />
            ),
            image: 'buttonGameStart'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Press the button again to stop the dance"
                    description="Step 3 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step3"
                />
            ),
            image: 'buttonGameStop'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Turn the onboard LED on while the hippo dances"
                    description="Step 4 title of the 'Button Game' how-to"
                    id="arc.howtos.buttonGame.step4"
                />
            ),
            image: 'buttonGameDance'
        }
    ]
};

/* eslint-disable @stylistic/max-len -- step titles are single strings for translation */
const trafficLight = {
    name: (
        <FormattedMessage
            defaultMessage="Traffic Light with a Distance Sensor"
            description="Name for the 'Traffic Light with a Distance Sensor' how-to"
            id="arc.howtos.trafficLight.name"
        />
    ),
    tags: [],
    category: CATEGORIES.intermediate,
    img: thumbTrafficLight,
    urlId: 'trafficLight',
    steps: [
        {
            title: (
                <FormattedMessage
                    defaultMessage="Get the parts: a breadboard, a Pico W, an RCWL-1601 distance sensor (it works like an HC-SR04), red, yellow and green LEDs, three 330 Ω resistors and wires"
                    description="Step 1 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step1"
                />
            ),
            image: 'trafficLightParts'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Put the wires on the breadboard like this"
                    description="Step 2 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step2"
                />
            ),
            image: 'trafficLightWires'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Add the Pico W, the LEDs and the resistors: red to GP14, yellow to GP13, green to GP12"
                    description="Step 3 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step3"
                />
            ),
            image: 'trafficLightLeds'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Add the distance sensor: trig to GP16, echo to GP17"
                    description="Step 4 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step4"
                />
            ),
            image: 'trafficLightSensor'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Plug the USB cable into the Pico W and your computer"
                    description="Step 5 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step5"
                />
            ),
            image: 'trafficLightUsb'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Choose Board > Connect a board, or Board > Use the simulated board"
                    description="Step 6 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step6"
                />
            ),
            image: 'sensorsIntroConnect'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Choose a Sprite: pick the Traffic Light from Electronics"
                    description="Step 7 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step7"
                />
            ),
            image: 'trafficLightSprite'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="In Variables, make a variable called distance"
                    description="Step 8 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step8"
                />
            ),
            image: 'trafficLightVariable'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="When the green flag is clicked, forever: set distance from the sensor (trig 16, echo 17) and say it"
                    description="Step 9 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step9"
                />
            ),
            image: 'trafficLightRead'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Add an if-else: if distance < 5, turn pin 14 on and pins 13 and 12 off, and switch to the red costume"
                    description="Step 10 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step10"
                />
            ),
            image: 'trafficLightRed'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="In the else, add another if-else: if distance < 10, turn pin 13 on and pins 14 and 12 off, yellow costume"
                    description="Step 11 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step11"
                />
            ),
            image: 'trafficLightYellow'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="In the last else, turn pin 12 on and pins 14 and 13 off, green costume"
                    description="Step 12 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step12"
                />
            ),
            image: 'trafficLightGreen'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Click the green flag and move the Distance slider (or your hand) closer: under 5 cm is red"
                    description="Step 13 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step13"
                />
            ),
            image: 'trafficLightRunRed'
        },
        {
            title: (
                <FormattedMessage
                    defaultMessage="Under 10 cm is yellow, and 10 cm or more is green. Try it!"
                    description="Step 14 title of the 'Traffic Light with a Distance Sensor' how-to"
                    id="arc.howtos.trafficLight.step14"
                />
            ),
            image: 'trafficLightRunYellow'
        }
    ]
};
/* eslint-enable @stylistic/max-len */

export default {getStarted, sensorsIntro, buttonGame, trafficLight};
