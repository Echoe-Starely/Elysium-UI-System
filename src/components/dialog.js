export const createDialog = () => class Dialog extends HTMLElement {
    connectedCallback() {
      this.abort?.abort(); this.abort = new AbortController(); this.dialog = this.querySelector('dialog');
      if (!this.dialog) return;
      this.addEventListener('click', event => { if (event.target.closest('[data-eu-close]')) this.close(); }, { signal: this.abort.signal });
      this.dialog.addEventListener('close', () => {
        this.source?.isConnected && this.source.focus();
        this.dispatchEvent(new CustomEvent('eu-close', { bubbles: true, composed: true, detail: { returnValue: this.dialog.returnValue } }));
      }, { signal: this.abort.signal });
      this.dialog.addEventListener('click', event => {
        if (event.target !== this.dialog || !this.hasAttribute('dismissible')) return;
        const bounds = this.dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) this.close();
      }, { signal: this.abort.signal });
    }
    disconnectedCallback() { this.abort?.abort(); }
    show() { if (!this.dialog || this.dialog.open) return; this.source = this.ownerDocument.activeElement; this.dialog.returnValue = ''; this.dialog.showModal(); }
    close(returnValue = '') { if (this.dialog?.open) this.dialog.close(String(returnValue)); }
  };
