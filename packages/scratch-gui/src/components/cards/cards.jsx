import PropTypes from 'prop-types';
import React, {Fragment, useCallback, useEffect} from 'react';
import classNames from 'classnames';
import {FormattedMessage, defineMessages, useIntl} from 'react-intl';
import Draggable from 'react-draggable';

import styles from './card.css';

import shrinkIcon from './icon--shrink.svg';
import expandIcon from './icon--expand.svg';

import rightArrow from './icon--next.svg';
import leftArrow from './icon--prev.svg';

import helpIcon from '../../lib/assets/icon--tutorials.svg';
import closeIcon from './icon--close.svg';

import {translateVideo} from '../../lib/libraries/decks/translate-video.js';
import {translateImage} from '../../lib/libraries/decks/translate-image.js';

import {KEY} from '../../lib/navigation-keys.js';
import {openStandalone, standaloneUrl} from '../../lib/arc-tutorial-popout.js';

const labelMap = defineMessages({
    tutorialsIcon: {
        id: 'gui.cards.tutorialsIcon',
        defaultMessage: 'Tutorials icon',
        description: 'Label for help icon'
    },
    shrinkIcon: {
        id: 'gui.cards.shrinkIcon',
        defaultMessage: 'Shrink icon',
        description: 'Title for button to shrink how-to card'
    },
    expandIcon: {
        id: 'gui.cards.expandIcon',
        defaultMessage: 'Expand icon',
        description: 'Title for button to expand how-to card'
    },
    closeIcon: {
        id: 'gui.cards.closeIcon',
        defaultMessage: 'Close icon',
        description: 'Title for button to close how-to card'
    },
    leftArrowIcon: {
        id: 'gui.cards.leftArrowIcon',
        defaultMessage: 'Left arrow icon',
        description: 'Title for button to go to previous step in how-to card'
    },
    rightArrowIcon: {
        id: 'gui.cards.rightArrowIcon',
        defaultMessage: 'Right arrow icon',
        description: 'Title for button to go to next step in how-to card'
    },
    previousStepButton: {
        id: 'gui.cards.previousStepButton',
        defaultMessage: 'Previous step',
        description: 'Title for button to go to previous step in how-to card'
    },
    nextStepButton: {
        id: 'gui.cards.nextStepButton',
        defaultMessage: 'Next step',
        description: 'Title for button to go to next step in how-to card'
    },
    popout: {
        id: 'arc.cards.popout',
        defaultMessage: 'Open in a new window',
        description: 'Title for button to open the how-to in its own window'
    }
});

// Bootstrap Icons 1.11.3 (MIT) box-arrow-up-right, the two paths copied as they are in the icon file.
/* eslint-disable @stylistic/max-len */
const BOX_ARROW_BOX = 'M8.636 3.5a.5.5 0 0 0-.5-.5H1.5A1.5 1.5 0 0 0 0 4.5v10A1.5 1.5 0 0 0 1.5 16h10a1.5 1.5 0 0 0 1.5-1.5V7.864a.5.5 0 0 0-1 0V14.5a.5.5 0 0 1-.5.5h-10a.5.5 0 0 1-.5-.5v-10a.5.5 0 0 1 .5-.5h6.636a.5.5 0 0 0 .5-.5';
const BOX_ARROW_ARROW = 'M16 .5a.5.5 0 0 0-.5-.5h-5a.5.5 0 0 0 0 1h3.793L6.146 9.146a.5.5 0 1 0 .708.708L15 1.707V5.5a.5.5 0 0 0 1 0z';
/* eslint-enable @stylistic/max-len */

const CardHeader = ({
    deckId, locale, onCloseCards, onShrinkExpandCards, onShowAll, totalSteps, step, expanded
}) => {
    const intl = useIntl();
    const headerClassName = expanded ? styles.headerButtons :
        classNames(styles.headerButtons, styles.headerButtonsHidden);
    const popoutLabel = intl.formatMessage(labelMap.popout);
    const handlePopout = useCallback(() => {
        if (openStandalone(standaloneUrl(deckId, step + 1, locale))) onCloseCards();
    }, [deckId, step, locale, onCloseCards]);

    return (<div className={headerClassName}>
        <button
            className={styles.allButton}
            onClick={onShowAll}
        >
            <img
                className={styles.helpIcon}
                src={helpIcon}
                alt={intl.formatMessage(labelMap.tutorialsIcon)}
            />
            <FormattedMessage
                defaultMessage="Tutorials"
                description="Title for button to return to tutorials library"
                id="gui.cards.all-tutorials"
            />
        </button>
        {totalSteps > 1 ? (
            <div className={styles.stepsList}>
                {Array(totalSteps).fill(0)
                    .map((_, i) => (
                        <div
                            className={i === step ? styles.activeStepPip : styles.inactiveStepPip}
                            key={`pip-step-${i}`}
                        />
                    ))}
            </div>
        ) : null}
        <div className={styles.headerButtonsRight}>
            <button
                type="button"
                id="arc_tut_popout"
                className={classNames(styles.shrinkExpandButton, 'arc-tut-icon', 'arc-tut-popout')}
                title={popoutLabel}
                aria-label={popoutLabel}
                onClick={handlePopout}
            >
                <svg
                    viewBox="0 0 16 16"
                    width="16"
                    height="16"
                    fill="currentColor"
                    aria-hidden="true"
                    focusable="false"
                >
                    <path
                        fillRule="evenodd"
                        d={BOX_ARROW_BOX}
                    />
                    <path
                        fillRule="evenodd"
                        d={BOX_ARROW_ARROW}
                    />
                </svg>
                <span className="arc-tut-popout-label">{popoutLabel}</span>
            </button>
            <button
                className={styles.shrinkExpandButton}
                onClick={onShrinkExpandCards}
            >
                <img
                    draggable={false}
                    src={expanded ? shrinkIcon : expandIcon}
                    alt={expanded ? intl.formatMessage(labelMap.shrinkIcon) : intl.formatMessage(labelMap.expandIcon)}
                />
                {expanded ?
                    <FormattedMessage
                        defaultMessage="Shrink"
                        description="Title for button to shrink how-to card"
                        id="gui.cards.shrink"
                    /> :
                    <FormattedMessage
                        defaultMessage="Expand"
                        description="Title for button to expand how-to card"
                        id="gui.cards.expand"
                    />
                }
            </button>
            <button
                className={styles.removeButton}
                onClick={onCloseCards}
            >
                <img
                    className={styles.closeIcon}
                    src={closeIcon}
                    alt={intl.formatMessage(labelMap.closeIcon)}
                />
                <FormattedMessage
                    defaultMessage="Close"
                    description="Title for button to close how-to card"
                    id="gui.cards.close"
                />
            </button>
        </div>
    </div>);
};

// Arrow Sensors Junior: no hosted video player. Video steps render nothing.
const VideoStep = () => null;

const ImageStep = ({title, image}) => (<Fragment>
    <div className={styles.stepTitle}>
        {title}
    </div>
    <div className={styles.stepImageContainer}>
        <img
            className={styles.stepImage}
            draggable={false}
            key={image} /* Use src as key to prevent hanging around on slow connections */
            src={image}
        />
    </div>
</Fragment>
);

ImageStep.propTypes = {
    image: PropTypes.string.isRequired,
    title: PropTypes.node.isRequired
};

const NextPrevButtons = ({isRtl, onNextStep, onPrevStep, expanded}) => {
    const intl = useIntl();

    return (<Fragment>
        {onNextStep ? (
            <div>
                <div className={expanded ? (isRtl ? styles.leftCard : styles.rightCard) : styles.hidden} />
                <button
                    className={expanded ? (isRtl ? styles.leftButton : styles.rightButton) : styles.hidden}
                    onClick={onNextStep}
                    aria-label={intl.formatMessage(labelMap.nextStepButton)}
                >
                    <img
                        draggable={false}
                        src={isRtl ? leftArrow : rightArrow}
                        alt={isRtl ?
                            intl.formatMessage(labelMap.leftArrowIcon) :
                            intl.formatMessage(labelMap.rightArrowIcon)}
                    />
                </button>
            </div>
        ) : null}
        {onPrevStep ? (
            <div>
                <div className={expanded ? (isRtl ? styles.rightCard : styles.leftCard) : styles.hidden} />
                <button
                    className={expanded ? (isRtl ? styles.rightButton : styles.leftButton) : styles.hidden}
                    onClick={onPrevStep}
                    aria-label={intl.formatMessage(labelMap.previousStepButton)}
                >
                    <img
                        draggable={false}
                        src={isRtl ? rightArrow : leftArrow}
                        alt={
                            isRtl ?
                                intl.formatMessage(labelMap.rightArrowIcon) :
                                intl.formatMessage(labelMap.leftArrowIcon)}
                    />
                </button>
            </div>
        ) : null}
    </Fragment>);
};

NextPrevButtons.propTypes = {
    expanded: PropTypes.bool.isRequired,
    isRtl: PropTypes.bool,
    onNextStep: PropTypes.func,
    onPrevStep: PropTypes.func
};
CardHeader.propTypes = {
    deckId: PropTypes.string,
    expanded: PropTypes.bool.isRequired,
    locale: PropTypes.string,
    onCloseCards: PropTypes.func.isRequired,
    onShowAll: PropTypes.func.isRequired,
    onShrinkExpandCards: PropTypes.func.isRequired,
    step: PropTypes.number,
    totalSteps: PropTypes.number
};

const PreviewsStep = ({deckIds, content, onActivateDeckFactory, onShowAll}) => (
    <Fragment>
        <div className={styles.stepTitle}>
            <FormattedMessage
                defaultMessage="More things to try!"
                description="Title card with more things to try"
                id="gui.cards.more-things-to-try"
            />
        </div>
        <div className={styles.decks}>
            {deckIds.slice(0, 2).map(id => (
                <div
                    className={styles.deck}
                    key={`deck-preview-${id}`}
                    onClick={onActivateDeckFactory(id)}
                >
                    <img
                        className={styles.deckImage}
                        draggable={false}
                        src={content[id].img}
                    />
                    <div className={styles.deckName}>{content[id].name}</div>
                </div>
            ))}
        </div>
        <div className={styles.seeAll}>
            <div
                className={styles.seeAllButton}
                onClick={onShowAll}
            >
                <FormattedMessage
                    defaultMessage="See more"
                    description="Title for button to see more in how-to library"
                    id="gui.cards.see-more"
                />
            </div>
        </div>
    </Fragment>
);

PreviewsStep.propTypes = {
    content: PropTypes.shape({
        id: PropTypes.shape({
            name: PropTypes.node.isRequired,
            img: PropTypes.string.isRequired,
            steps: PropTypes.arrayOf(PropTypes.shape({
                title: PropTypes.node,
                image: PropTypes.string,
                video: PropTypes.string,
                deckIds: PropTypes.arrayOf(PropTypes.string)
            }))
        })
    }).isRequired,
    deckIds: PropTypes.arrayOf(PropTypes.string).isRequired,
    onActivateDeckFactory: PropTypes.func.isRequired,
    onShowAll: PropTypes.func.isRequired
};

const PreviewExternalStep = ({externalResources, onShowAll}) => (
    <Fragment>
        <div className={styles.stepTitle}>
            <FormattedMessage
                defaultMessage="More things to try!"
                description="Title card with more things to try"
                id="gui.cards.more-things-to-try"
            />
        </div>
        <div className={styles.resources}>
            {Object.keys(externalResources).slice(0, 2)
                .map(id => (
                    <a
                        className={styles.resource}
                        key={`resource-preview-${id}`}
                        href={externalResources[id].url}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <img
                            className={styles.resourceImage}
                            draggable={false}
                            src={externalResources[id].img}
                        />
                        <div className={styles.resourceName}>{externalResources[id].name}</div>
                    </a>
                ))}
        </div>
        <div className={styles.seeAll}>
            <div
                className={styles.seeAllButton}
                onClick={onShowAll}
            >
                <FormattedMessage
                    defaultMessage="See more"
                    description="Title for button to see more in how-to library"
                    id="gui.cards.see-more"
                />
            </div>
        </div>
    </Fragment>
);

PreviewExternalStep.propTypes = {
    externalResources: PropTypes.shape({
        id: PropTypes.shape({
            name: PropTypes.node.isRequired,
            img: PropTypes.string.isRequired,
            url: PropTypes.string.isRequired
        })
    }).isRequired,
    onShowAll: PropTypes.func.isRequired
};

const Cards = props => {
    const {
        activeDeckId,
        content,
        dragging,
        isRtl,
        locale,
        onActivateDeckFactory,
        onCloseCards,
        onShrinkExpandCards,
        onDrag,
        onStartDrag,
        onEndDrag,
        onShowAll,
        onNextStep,
        onPrevStep,
        step,
        expanded,
        showVideos,
        ...posProps
    } = props;
    let {x, y} = posProps;

    useEffect(() => {
        if (activeDeckId === null) return;
        
        const handleKeyDown = e => {
            if (e.key === KEY.ESCAPE) {
                e.preventDefault();

                onCloseCards();
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onCloseCards, activeDeckId]);

    if (activeDeckId === null) return;

    // Tutorial cards need to calculate their own dragging bounds
    // to allow for dragging the cards off the left, right and bottom
    // edges of the workspace.
    const cardHorizontalDragOffset = 400; // ~80% of card width
    const cardVerticalDragOffset = expanded ? 257 : 0; // ~80% of card height, if expanded
    const menuBarHeight = 48; // TODO: get pre-calculated from elsewhere?
    const wideCardWidth = 500;

    if (x === 0 && y === 0) {
        // initialize positions
        x = isRtl ? (-190 - wideCardWidth - cardHorizontalDragOffset) : 292;
        x += cardHorizontalDragOffset;
        // The tallest cards are about 320px high, and the default position is pinned
        // to near the bottom of the blocks palette to allow room to work above.
        const tallCardHeight = 320;
        const bottomMargin = 60; // To avoid overlapping the backpack region
        y = window.innerHeight - tallCardHeight - bottomMargin - menuBarHeight;
    }

    const steps = content[activeDeckId].steps;

    return (
        // Custom overlay to act as the bounding parent for the draggable, using values from above
        <div
            className={styles.cardContainerOverlay}
            style={{
                width: `${window.innerWidth + (2 * cardHorizontalDragOffset)}px`,
                height: `${window.innerHeight - menuBarHeight + cardVerticalDragOffset}px`,
                top: `${menuBarHeight}px`,
                left: `${-cardHorizontalDragOffset}px`
            }}
        >
            <Draggable
                bounds="parent"
                cancel="#video-div" // disable dragging on video div
                position={{x: x, y: y}}
                onDrag={onDrag}
                onStart={onStartDrag}
                onStop={onEndDrag}
            >
                <div className={styles.cardContainer}>
                    <div className={styles.card}>
                        <CardHeader
                            deckId={content[activeDeckId].urlId || activeDeckId}
                            locale={locale}
                            expanded={expanded}
                            step={step}
                            totalSteps={steps.length}
                            onCloseCards={onCloseCards}
                            onShowAll={onShowAll}
                            onShrinkExpandCards={onShrinkExpandCards}
                        />
                        <div className={expanded ? styles.stepBody : styles.hidden}>
                            {steps[step].deckIds ? (
                                <PreviewsStep
                                    content={content}
                                    deckIds={steps[step].deckIds}
                                    onActivateDeckFactory={onActivateDeckFactory}
                                    onShowAll={onShowAll}
                                />
                            ) : (
                                steps[step].externalResources ? (
                                    <PreviewExternalStep
                                        externalResources={steps[step].externalResources}
                                        onShowAll={onShowAll}
                                    />
                                ) :
                                    steps[step].video ? (
                                        showVideos ?
                                            (
                                                <VideoStep
                                                    dragging={dragging}
                                                    expanded={expanded}
                                                    video={translateVideo(steps[step].video, locale)}
                                                />
                                            ) : (
                                                <ImageStep
                                                    image={content[activeDeckId].img}
                                                    title={content[activeDeckId].name}
                                                />
                                            )
                                    ) : (
                                        <ImageStep
                                            image={translateImage(steps[step].image, locale)}
                                            title={steps[step].title}
                                        />
                                    )
                            )}
                            {steps[step].trackingPixel && steps[step].trackingPixel}
                        </div>
                        <NextPrevButtons
                            expanded={expanded}
                            isRtl={isRtl}
                            onNextStep={step < steps.length - 1 ? onNextStep : null}
                            onPrevStep={step > 0 ? onPrevStep : null}
                        />
                    </div>
                </div>
            </Draggable>
        </div>
    );
};

Cards.propTypes = {
    activeDeckId: PropTypes.string.isRequired,
    content: PropTypes.shape({
        id: PropTypes.shape({
            name: PropTypes.node.isRequired,
            img: PropTypes.string.isRequired,
            steps: PropTypes.arrayOf(PropTypes.shape({
                title: PropTypes.node,
                image: PropTypes.string,
                video: PropTypes.string,
                deckIds: PropTypes.arrayOf(PropTypes.string)
            }))
        })
    }),
    dragging: PropTypes.bool.isRequired,
    expanded: PropTypes.bool.isRequired,
    isRtl: PropTypes.bool.isRequired,
    locale: PropTypes.string.isRequired,
    onActivateDeckFactory: PropTypes.func.isRequired,
    onCloseCards: PropTypes.func.isRequired,
    onDrag: PropTypes.func,
    onEndDrag: PropTypes.func,
    onNextStep: PropTypes.func.isRequired,
    onPrevStep: PropTypes.func.isRequired,
    onShowAll: PropTypes.func,
    onShrinkExpandCards: PropTypes.func.isRequired,
    onStartDrag: PropTypes.func,
    showVideos: PropTypes.bool,
    step: PropTypes.number.isRequired,
    x: PropTypes.number,
    y: PropTypes.number
};

export {
    Cards as default,
    // Others exported for testability
    ImageStep,
    VideoStep
};
