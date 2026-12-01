/* Shivrang PDP — assets/shivrang-pdp.js */
(() => {
  if (window.__svPdp) return;
  window.__svPdp = true;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- toast ---------- */
  let toastEl, toastT;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'sv-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('is-on'), 2500);
  }

  /* ---------- cart ---------- */
  const root = (window.Shopify && Shopify.routes && Shopify.routes.root) || '/';

  async function refreshCartUI(variantId) {
    const drawer = $('cart-drawer');
    const ids = drawer ? 'cart-drawer,cart-icon-bubble' : 'cart-icon-bubble';
    try {
      const res = await fetch(`${root}?sections=${ids}`);
      const sections = await res.json();
      const bubble = $('#cart-icon-bubble');
      if (bubble && sections['cart-icon-bubble']) {
        const el = new DOMParser().parseFromString(sections['cart-icon-bubble'], 'text/html').querySelector('.shopify-section');
        if (el) bubble.innerHTML = el.innerHTML;
      }
      if (drawer && typeof drawer.renderContents === 'function') {
        drawer.renderContents({ id: variantId, sections });
        return;
      }
    } catch (e) { /* fall through to toast */ }
    toast('Added to cart');
  }

  async function addToCart(id, quantity = 1) {
    const res = await fetch(`${root}cart/add.js`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ items: [{ id: Number(id), quantity: Number(quantity) }] })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.description || data.message || 'Could not add to cart');
    await refreshCartUI(id);
    return data;
  }

  /* ---------- lightbox ---------- */
  let box;
  function openLightbox(html) {
    if (!box) {
      box = document.createElement('dialog');
      box.className = 'sv-lightbox';
      box.innerHTML = '<button class="sv-lightbox__close" aria-label="Close">×</button><div class="sv-lightbox__body"></div>';
      document.body.appendChild(box);
      box.addEventListener('click', (e) => {
        if (e.target.matches('.sv-lightbox__close') || e.target === box || e.target.classList.contains('sv-lightbox__body')) box.close();
        else if (e.target.tagName === 'IMG') e.target.classList.toggle('is-zoomed');
      });
      box.addEventListener('close', () => { $('.sv-lightbox__body', box).innerHTML = ''; });
    }
    $('.sv-lightbox__body', box).innerHTML = html;
    box.showModal();
  }

  /* ---------- global delegated clicks ---------- */
  document.addEventListener('click', async (e) => {
    const t = e.target;

    const zoom = t.closest('[data-zoom]');
    if (zoom) { openLightbox(`<img src="${zoom.dataset.zoom}" alt="">`); return; }

    const qa = t.closest('[data-quick-add]');
    if (qa) {
      qa.disabled = true;
      try { await addToCart(qa.dataset.quickAdd, 1); } catch (err) { toast(err.message); }
      qa.disabled = false;
      return;
    }

    const scrollBtn = t.closest('[data-scroll]');
    if (scrollBtn) {
      const track = $('[data-track]', scrollBtn.closest('[data-carousel]'));
      track.scrollBy({ left: Number(scrollBtn.dataset.scroll) * track.clientWidth, behavior: 'smooth' });
      return;
    }

    const share = t.closest('[data-share]');
    if (share) {
      const data = { title: share.dataset.title, url: location.href };
      if (navigator.share) { try { await navigator.share(data); } catch (_) {} }
      else { await navigator.clipboard?.writeText(location.href); toast('Link copied'); }
    }
  });

  /* ---------- product (variants, qty, add to cart, sticky) ---------- */
  function initProduct(el) {
    if (el.dataset.svInit) return;
    el.dataset.svInit = '1';

    const form = $('form.sv-form', el);
    if (!form) return;
    const variantsEl = $('[data-sv-variants]', el);
    const variants = variantsEl ? JSON.parse(variantsEl.textContent) : [];
    const idInput = $('[data-variant-id]', form);
    const fieldsets = $$('[data-option]', form);
    const atc = $('[data-atc]', form);
    const atcLabel = $('[data-atc-label]', form);
    const qtyInput = $('[data-qty-input]', form);
    const sticky = $('[data-sticky]', el);
    const addText = atcLabel ? atcLabel.textContent.trim() : 'Add to cart';
    const labels = { add: (el.dataset.add || addText), sold: el.dataset.sold || 'Sold out' };

    const setText = (sel, val, hide) => {
      $$(sel, el).forEach((n) => { n.textContent = val || ''; if (hide !== undefined) n.hidden = hide; });
    };

    function applyVariant(v, userChanged) {
      const stock = $('[data-stock]', el);
      const stockText = $('[data-stock-text]', el);
      if (!v) {
        idInput.value = '';
        atc.disabled = true;
        const buy0 = $('[data-buy]', el);
        if (buy0) buy0.disabled = true;
        if (stock) stock.classList.add('is-out');
        if (stockText) stockText.textContent = 'Unavailable';
        return;
      }
      idInput.value = v.id;
      setText('[data-price],[data-price-sticky]', v.price);
      setText('[data-compare],[data-compare-sticky]', v.compare, !v.compare || !v.off);
      setText('[data-off]', v.off ? `${v.off}% off` : '', !v.off);
      if (stock) stock.classList.toggle('is-out', !v.available);
      if (stockText && !v.available) stockText.dataset.inStock = stockText.dataset.inStock || stockText.textContent;
      if (stockText) stockText.textContent = v.available ? (stockText.dataset.inStock || stockText.textContent) : labels.sold;
      atc.disabled = !v.available;
      const buy = $('[data-buy]', el);
      if (buy) buy.disabled = !v.available;
      if (atcLabel) atcLabel.textContent = v.available ? labels.add : labels.sold;
      const sBtn = $('[data-sticky-atc]', el);
      if (sBtn) { sBtn.disabled = !v.available; $('[data-sticky-label]', sBtn).textContent = v.available ? labels.add : labels.sold; }

      const url = new URL(location.href);
      url.searchParams.set('variant', v.id);
      history.replaceState({}, '', url);

      if (userChanged && v.media) {
        const fig = $(`[data-media-id="${v.media}"]`, el);
        if (fig) fig.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    // remember the original in-stock message
    const st = $('[data-stock-text]', el);
    if (st) st.dataset.inStock = st.textContent.trim();

    function currentVariant() {
  if (!fieldsets.length) {
    return variants.find(
      (v) => String(v.id) === String(idInput.value)
    );
  }

  const selected = fieldsets.map((f) => {
    return $('input:checked', f)?.value;
  });

  if (selected.some((value) => value === undefined)) {
    return null;
  }

  return variants.find((v) =>
    v.options.length === selected.length &&
    v.options.every((option, index) => option === selected[index])
  );
}
// Initialize selected variant on page load
const initialVariant = currentVariant();

if (initialVariant) {
  applyVariant(initialVariant, false);
}

    form.addEventListener('change', (e) => {
      if (e.target.closest('[data-option]')) applyVariant(currentVariant(), true);
    });

    // quantity
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-qty]');
      if (!b) return;
      qtyInput.value = Math.max(1, (parseInt(qtyInput.value, 10) || 1) + Number(b.dataset.qty));
    });

    // add to cart
    form.addEventListener('submit', async (e) => {
      // "Buy now": let Shopify add the item and go straight to checkout
      if (e.submitter && e.submitter.name === 'checkout') {
        if (!idInput.value) e.preventDefault();
        return;
      }
      e.preventDefault();
      if (atc.disabled || !idInput.value) return;
      atc.disabled = true;
      atc.classList.add('is-loading');
      try { await addToCart(idInput.value, qtyInput.value); }
      catch (err) { toast(err.message); }
      atc.classList.remove('is-loading');
      applyVariant(currentVariant());
    });

    // sticky bar
    if (sticky) {
      const anchor = $('[data-atc-anchor]', el);
      new IntersectionObserver(([en]) => {
        const show = !en.isIntersecting && en.boundingClientRect.top < 0;
        sticky.classList.toggle('is-visible', show);
        sticky.setAttribute('aria-hidden', show ? 'false' : 'true');
      }).observe(anchor);
      $('[data-sticky-atc]', sticky).addEventListener('click', () => form.requestSubmit());
    }
  }

  const initAll = (scope = document) => $$('[data-sv-product]', scope).forEach(initProduct);
  document.addEventListener('DOMContentLoaded', () => initAll());
  document.addEventListener('shopify:section:load', (e) => initAll(e.target));
  if (document.readyState !== 'loading') initAll();
})();


