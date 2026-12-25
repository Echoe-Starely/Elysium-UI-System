let sequence = 0;

export const createFloatingControl = () => class FloatingControl extends HTMLElement {
    static observedAttributes = ['expanded', 'state'];
    get expanded() { return this.hasAttribute('expanded'); }
    set expanded(value) { this.toggleAttribute('expanded', Boolean(value)); }
    connectedCallback() {
      this.abort?.abort(); this.abort = new AbortController();
      this.trigger = this.querySelector('[data-eu-trigger]'); this.panel = this.querySelector('[data-eu-panel]');
      if (!this.trigger || !this.panel) return;
      this.panel.id ||= `eu-floating-${++sequence}`;
      this.panel.setAttribute('role', 'group');
      const label = this.getAttribute('aria-label');
      if (!label?.trim()) throw new TypeError('Caller must provide eu-floating-control aria-label');
      this.panel.setAttribute('aria-label', label);
      this.trigger.setAttribute('aria-controls', this.panel.id);
      this.trigger.addEventListener('click', event => {
        if (this.expanded) this.collapse(); else {
          this.expand();
          if (event.detail === 0) this.panel.querySelector('button:not(:disabled),a[href],input:not(:disabled)')?.focus();
        }
      }, { signal: this.abort.signal });
      this.ownerDocument.addEventListener('pointerdown', event => {
        if (this.expanded && !event.composedPath().includes(this)) this.collapse({ restoreFocus: false });
      }, { signal: this.abort.signal });
      this.addEventListener('keydown', event => {
        if (event.key === 'Escape' && this.expanded) { event.preventDefault(); event.stopPropagation(); this.collapse(); }
      }, { signal: this.abort.signal });
      this.addEventListener('focusout', event => {
        if (this.expanded && event.relatedTarget && !this.contains(event.relatedTarget)) this.collapse({ restoreFocus: false });
      }, { signal: this.abort.signal });
      this.sync();
    }
    disconnectedCallback() { this.abort?.abort(); }
    attributeChangedCallback() { this.sync(); }
    sync() {
      if (!this.trigger || !this.panel) return;
      this.trigger.setAttribute('aria-expanded', String(this.expanded));
      this.panel.hidden = !this.expanded;
      this.setAttribute('aria-busy', String(this.getAttribute('state') === 'busy'));
    }
    expand() {
      if (this.expanded) return;
      this.expanded = true;
      this.dispatchEvent(new CustomEvent('eu-toggle', { bubbles: true, composed: true, detail: { expanded: true } }));
    }
    collapse({ restoreFocus = true } = {}) {
      if (!this.expanded) return;
      this.expanded = false;
      if (restoreFocus) this.trigger?.focus();
      this.dispatchEvent(new CustomEvent('eu-toggle', { bubbles: true, composed: true, detail: { expanded: false } }));
    }
  };
