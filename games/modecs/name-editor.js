(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.ModecsNameEditor = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";
    return class ModecsNameEditor {
        constructor({ root, canvas, getExports, host = window }) {
            this.canvas = canvas;
            this.getExports = getExports;
            this.host = host;
            this.trigger = root.querySelector("#name-trigger");
            this.editor = root.querySelector("#name-editor");
            this.form = root.querySelector("#name-form");
            this.input = root.querySelector("#player-name-input");
            this.cancelButton = root.querySelector("#name-cancel");
            this.error = root.querySelector("#name-error");
            this.pointer = 0;
            this.closing = false;
            this.opening = false;
            this.connections = this.form.querySelector?.(".name-room-connections");
            this.form.addEventListener("pointerenter", event => this.bop(event));
            this.form.addEventListener("pointerleave", event => this.bop(event));
            this.form.addEventListener("pointermove", event => {
                if (this.lastBopPointer && Math.hypot(event.clientX-this.lastBopPointer.x,event.clientY-this.lastBopPointer.y) > 1) this.lastBopPointer = null;
            });
            this.trigger.addEventListener("click", () => this.open(true));
            this.form.addEventListener("submit", event => { event.preventDefault(); this.save(); });
            this.cancelButton.addEventListener("click", () => this.cancel());
            this.input.addEventListener("input", () => { this.error.hidden = true; });
            // Register before GLFW so native editing keeps Backspace, arrows and IME input.
            for (const type of ["keydown", "keyup", "keypress"]) {
                host.addEventListener(type, event => {
                    if (this.editor.hidden || !this.form.contains(event.target)) return;
                    event.stopImmediatePropagation();
                    if (type !== "keydown" || event.isComposing) return;
                    if (event.key === "Escape") { event.preventDefault(); this.cancel(); }
                    else if (event.key === "Enter") {
                        event.preventDefault();
                        if (event.target === this.cancelButton) this.cancel();
                        else this.save();
                    }
                    else if (event.key === "Tab" && ((event.target === this.input && event.shiftKey) ||
                        (event.target === this.cancelButton && !event.shiftKey))) {
                        event.preventDefault();
                        (event.shiftKey ? this.cancelButton : this.input).focus();
                    }
                }, true);
            }
            host.addEventListener("resize", () => this.position());
            host.visualViewport?.addEventListener("resize", () => this.position());
            host.visualViewport?.addEventListener("scroll", () => this.position());
        }
        sync() {
            const game = this.getExports();
            const state = game?.WebNameEditorState?.() || 0;
            const count = game?.WebNameCellPointCount?.() || 0;
            const pointer = game?.WebNameCellPoints?.() || 0;
            this.trigger.hidden = this.closing || state !== 1 || !pointer || count < 3;
            if (!this.trigger.hidden) {
                const points = new Float32Array(game.memory.buffer, pointer, count * 2);
                const vertices = [];
                for (let i = 0; i < count; i++) {
                    vertices.push((points[i * 2] / 1200 * 100).toFixed(3) + "% " +
                        (points[i * 2 + 1] / 720 * 100).toFixed(3) + "%");
                }
                const polygon = "polygon(" + vertices.join(",") + ")";
                if (this.trigger.style.clipPath !== polygon) this.trigger.style.clipPath = polygon;
            }
            if (state === 2 && this.editor.hidden) this.open(false);
            else if (state !== 2 && !this.editor.hidden) this.close(false);
        }
        open(focus) {
            if (this.closing) return;
            const game = this.getExports();
            const pointer = game?.WebBeginNameEdit?.();
            if (!pointer) return;
            this.pointer = pointer;
            const bytes = new Uint8Array(game.memory.buffer, pointer, 21);
            let name = "";
            for (let i = 0; i < 20 && bytes[i]; i++) name += String.fromCharCode(bytes[i]);
            this.input.value = name;
            this.error.hidden = true;
            this.editor.hidden = false;
            this.trigger.hidden = true;
            this.position();
            this.animateOpen();
            // Focus inside the actual tap, before returning to the animation loop.
            if (focus) { this.input.focus(); this.input.select(); }
        }
        animateOpen() {
            this.lastBopPointer = null;
            this.panelAnimation?.cancel();
            this.backgroundAnimation?.cancel();
            this.backgroundAnimation = this.editor.animate?.([
                { backgroundColor: "rgba(0,0,0,0)" }, { backgroundColor: "rgba(0,0,0,.9)" }
            ], { duration: 80, easing: "ease-out" });
            const animation = this.form.animate?.([
                { transform: "scale(0)", offset: 0 },
                { transform: "scale(1.055)", offset: .67 },
                { transform: "scale(.994)", offset: .87 },
                { transform: "scale(1)", offset: 1 }
            ], { duration: 210, easing: "ease-out" });
            this.panelAnimation = animation;
            this.opening = !!animation;
            animation?.finished?.then(() => {
                if (this.panelAnimation === animation) this.opening = false;
            }, () => {});
            this.connectionAnimation?.cancel();
            this.connectionAnimation = this.connections?.animate?.([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
                { delay: 65, duration: 130, easing: "ease-out", fill: "backwards" });
        }
        bop(event) {
            if (this.editor.hidden || this.opening || this.closing) return;
            if (event && Number.isFinite(event.clientX)) {
                if (this.lastBopPointer && Math.hypot(event.clientX-this.lastBopPointer.x,event.clientY-this.lastBopPointer.y) < 1) return;
                this.lastBopPointer = { x: event.clientX, y: event.clientY };
            }
            this.panelAnimation?.cancel();
            this.panelAnimation = this.form.animate?.([
                { transform: "scale(1)" }, { transform: "scale(1.025,.985)", offset: .3 },
                { transform: "scale(.994,1.004)", offset: .7 }, { transform: "scale(1)" }
            ], { duration: 220, easing: "ease-out" });
        }
        position() {
            if (this.editor.hidden) return;
            const viewport = this.host.visualViewport;
            this.editor.style.top = (viewport?.offsetTop || 0) + "px";
            this.editor.style.left = (viewport?.offsetLeft || 0) + "px";
            this.editor.style.width = (viewport?.width || this.host.innerWidth) + "px";
            this.editor.style.height = (viewport?.height || this.host.innerHeight) + "px";
        }
        showError() {
            this.error.textContent = "Use 1–20 letters (A–Z), numbers, spaces, - or _.";
            this.error.hidden = false;
            this.input.focus();
        }
        save() {
            if (this.closing) return;
            const name = this.input.value.trim();
            if (!/^[A-Za-z0-9 _-]{1,20}$/.test(name)) { this.showError(); return; }
            const game = this.getExports();
            if (!this.pointer || !game?.WebEditingName?.()) return;
            // Refresh the view if WebAssembly memory grew while the form was open.
            const bytes = new Uint8Array(game.memory.buffer, this.pointer, 21);
            bytes.fill(0);
            for (let i = 0; i < name.length; i++) bytes[i] = name.charCodeAt(i);
            if (!game.WebFinishNameEdit(name.length, 1)) { this.showError(); return; }
            this.close(true);
        }
        cancel() {
            if (this.closing) return;
            this.getExports()?.WebFinishNameEdit?.(0, 0);
            this.close(true);
        }
        close(restoreFocus) {
            if (this.closing) return;
            this.closing = true;
            const transform = this.host.getComputedStyle?.(this.form)?.transform || "scale(1)";
            const background = this.host.getComputedStyle?.(this.editor)?.backgroundColor || "rgba(0,0,0,.9)";
            this.trigger.hidden = true;
            this.panelAnimation?.cancel();
            this.backgroundAnimation?.cancel();
            const finish = () => {
                this.editor.hidden = true;
                this.closing = false;
                this.opening = false;
                this.pointer = 0;
                this.input.blur();
                this.panelAnimation?.cancel();
                this.backgroundAnimation?.cancel();
                this.trigger.hidden = this.getExports()?.WebNameEditorState?.() !== 1;
                if (restoreFocus) this.canvas.focus({ preventScroll: true });
            };
            this.backgroundAnimation = this.editor.animate?.([
                { backgroundColor: background }, { backgroundColor: "rgba(0,0,0,0)" }
            ], { duration: 120, easing: "ease-in" });
            const animation = this.form.animate?.([{ transform }, { transform: "scale(0)" }],
                { duration: 120, easing: "ease-in", fill: "forwards" });
            this.panelAnimation = animation;
            this.connectionAnimation?.cancel();
            this.connectionAnimation = this.connections?.animate?.([{ strokeDashoffset: 0 }, { strokeDashoffset: 1 }],
                { duration: 85, easing: "ease-in", fill: "forwards" });
            if (animation?.finished) animation.finished.then(finish, finish);
            else finish();
        }
    };
});
