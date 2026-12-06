(function (root) {
    root.modecsPageVisibility = {
        install({ document, window, game, resumeAudio }) {
            const changed = () => {
                game.WebPageHidden(document.hidden ? 1 : 0);
                if (!document.hidden) resumeAudio();
            };
            const leaving = () => game.WebPageHidden(1);
            document.addEventListener("visibilitychange", changed);
            window.addEventListener("pagehide", leaving);
            window.addEventListener("pageshow", changed);
            changed();
            return () => {
                document.removeEventListener("visibilitychange", changed);
                window.removeEventListener("pagehide", leaving);
                window.removeEventListener("pageshow", changed);
            };
        }
    };
})(globalThis);
