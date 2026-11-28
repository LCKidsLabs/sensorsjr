import classNames from 'classnames';
import PropTypes from 'prop-types';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {defineMessages, useIntl} from 'react-intl';

import styles from './account-control.css';

const messages = defineMessages({
    signedInAs: {
        defaultMessage: 'Signed in as {name}',
        description: 'Menu bar button showing which Arrow Circuits account is signed in',
        id: 'arcPortal.menu.signedInAs'
    },
    signOut: {
        defaultMessage: 'Sign out',
        description: 'Menu item: sign out of the Arrow Circuits account',
        id: 'arcPortal.menu.signOut'
    }
});

const ArcAccountControl = ({account}) => {
    const intl = useIntl();
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = event => {
            if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };
        const onKeyDown = event => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    const toggle = useCallback(() => setOpen(wasOpen => !wasOpen), []);

    return (
        <div
            className={styles.accountControl}
            data-arc="account-control"
            ref={rootRef}
        >
            <button
                aria-expanded={open}
                aria-haspopup="menu"
                className={classNames(styles.button, {[styles.active]: open})}
                data-arc="account-button"
                type="button"
                onClick={toggle}
            >
                {intl.formatMessage(messages.signedInAs, {name: account.displayName})}
                <span
                    aria-hidden="true"
                    className={styles.caret}
                />
            </button>
            {open ? (
                <div
                    className={styles.dropdown}
                    role="menu"
                >
                    <a
                        className={styles.item}
                        data-arc="account-sign-out"
                        href={account.signOutHref}
                        role="menuitem"
                    >
                        {intl.formatMessage(messages.signOut)}
                    </a>
                </div>
            ) : null}
        </div>
    );
};

ArcAccountControl.propTypes = {
    account: PropTypes.shape({
        displayName: PropTypes.string,
        signOutHref: PropTypes.string
    }).isRequired
};

export {
    messages,
    ArcAccountControl as default
};
