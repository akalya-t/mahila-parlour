(() => {
  'use strict';

  /* --------------------------------------------------------------------------
     1. Conditional Popover Polyfill (Only when native Popover API is absent)
     -------------------------------------------------------------------------- */
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {
      // Progressive enhancement: links remain accessible if offline.
    });
  }

  /* --------------------------------------------------------------------------
     2. Responsive Site Navigation (Inline when it fits, Popover when narrow)
     -------------------------------------------------------------------------- */
  const header = document.querySelector('.site-header');
  const headerInner = document.querySelector('.header-inner');
  const siteMenu = document.querySelector('#site-menu');

  if (header && headerInner && siteMenu) {
    let lastHeaderWidth = 0;

    const updateNavLayout = () => {
      const currentWidth = headerInner.clientWidth;
      const wasWide = header.classList.contains('is-wide');

      // When collapsed, only re-measure if header grew to avoid thrashing.
      if (!wasWide && currentWidth <= lastHeaderWidth && lastHeaderWidth !== 0) {
        return;
      }
      lastHeaderWidth = currentWidth;

      const wasPopoverOpen = !wasWide && siteMenu.matches(':popover-open');

      header.classList.add('is-measuring');
      header.classList.add('is-wide');
      siteMenu.removeAttribute('popover');

      const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth + 1;

      if (fitsInline) {
        header.classList.add('is-wide');
        siteMenu.removeAttribute('popover');
      } else {
        header.classList.remove('is-wide');
        siteMenu.setAttribute('popover', 'auto');
        if (wasPopoverOpen && typeof siteMenu.showPopover === 'function') {
          try {
            siteMenu.showPopover();
          } catch {
            // Ignore if already open or polyfill pending.
          }
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(updateNavLayout);
      ro.observe(headerInner);
      ro.observe(siteMenu);
    } else {
      window.addEventListener('resize', updateNavLayout);
    }

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        lastHeaderWidth = 0;
        updateNavLayout();
      });
    }

    updateNavLayout();

    // Close mobile popover when a navigation link is clicked
    siteMenu.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!link) return;
      if (!header.classList.contains('is-wide') && typeof siteMenu.hidePopover === 'function') {
        try {
          siteMenu.hidePopover();
        } catch {
          // Safe no-op
        }
      }
    });
  }

  /* --------------------------------------------------------------------------
     3. Active Section Indicator (aria-current="page" on single-page anchors)
     -------------------------------------------------------------------------- */
  const navLinks = [...document.querySelectorAll('#site-menu a[href^="#"]')];
  const sectionIds = navLinks.map((a) => a.getAttribute('href').slice(1));
  const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);

  if (sections.length && 'IntersectionObserver' in window) {
    const setActiveLink = (activeId) => {
      navLinks.forEach((link) => {
        const matches = link.getAttribute('href') === `#${activeId}`;
        if (matches) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveLink(visible[0].target.id);
        }
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.4] }
    );

    sections.forEach((section) => observer.observe(section));
  }

  /* --------------------------------------------------------------------------
     4. Services Category Filter & Horizontal Scroll Controls
     -------------------------------------------------------------------------- */
  const filterButtons = [...document.querySelectorAll('.tab-btn[data-filter]')];
  const serviceCards = [...document.querySelectorAll('.service-card[data-category]')];
  const servicesTrack = document.querySelector('.services-grid');
  const prevScrollBtn = document.querySelector('.scroll-btn[data-scroll="prev"]');
  const nextScrollBtn = document.querySelector('.scroll-btn[data-scroll="next"]');
  const filterStatus = document.getElementById('services-filter-status');

  const updateScrollButtons = () => {
    if (!servicesTrack || !prevScrollBtn || !nextScrollBtn) return;
    const maxScroll = Math.max(0, servicesTrack.scrollWidth - servicesTrack.clientWidth);
    const atStart = servicesTrack.scrollLeft <= 2;
    const atEnd = servicesTrack.scrollLeft >= maxScroll - 2;

    const prevHadFocus = document.activeElement === prevScrollBtn;
    const nextHadFocus = document.activeElement === nextScrollBtn;

    prevScrollBtn.disabled = atStart;
    nextScrollBtn.disabled = atEnd;

    if (atStart && prevHadFocus && !nextScrollBtn.disabled) {
      nextScrollBtn.focus();
    } else if (atEnd && nextHadFocus && !prevScrollBtn.disabled) {
      prevScrollBtn.focus();
    }
  };

  if (servicesTrack && prevScrollBtn && nextScrollBtn) {
    const scrollByCard = (direction) => {
      const visibleCard = serviceCards.find((card) => !card.hidden);
      const gap = parseFloat(getComputedStyle(servicesTrack).columnGap || '20') || 20;
      const step = visibleCard ? visibleCard.offsetWidth + gap : 340;
      servicesTrack.scrollBy({ left: direction * step });
    };

    prevScrollBtn.addEventListener('click', () => scrollByCard(-1));
    nextScrollBtn.addEventListener('click', () => scrollByCard(1));

    let scrollRaf;
    servicesTrack.addEventListener(
      'scroll',
      () => {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = requestAnimationFrame(updateScrollButtons);
      },
      { passive: true }
    );

    if ('onscrollend' in window) {
      servicesTrack.addEventListener('scrollend', updateScrollButtons);
    }

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(updateScrollButtons).observe(servicesTrack);
    }

    updateScrollButtons();
  }

  if (filterButtons.length && serviceCards.length) {
    filterButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const chosen = button.dataset.filter;
        filterButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn === button)));

        let visibleCount = 0;
        serviceCards.forEach((card) => {
          const matches = chosen === 'all' || card.dataset.category === chosen;
          card.hidden = !matches;
          if (matches) visibleCount += 1;
        });

        if (servicesTrack) {
          servicesTrack.scrollTo({ left: 0, behavior: 'auto' });
          requestAnimationFrame(updateScrollButtons);
        }

        if (filterStatus) {
          filterStatus.textContent = `Showing ${visibleCount} ${visibleCount === 1 ? 'service' : 'services'}.`;
        }
      });
    });
  }

  /* --------------------------------------------------------------------------
     5. Quick Booking Dialog & Service Pre-Selection
     -------------------------------------------------------------------------- */
  const bookingDialog = document.getElementById('booking-dialog');
  const openDialogButtons = [...document.querySelectorAll('[data-open-booking]')];
  const closeDialogButtons = [...document.querySelectorAll('[data-close-booking]')];

  const preselectService = (formEl, serviceName) => {
    if (!formEl || !serviceName) return;
    const select = formEl.querySelector('select[name="service"]');
    if (!select) return;
    const match = [...select.options].find((opt) => opt.value === serviceName);
    if (match) {
      select.value = serviceName;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  if (bookingDialog) {
    openDialogButtons.forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const serviceName = trigger.dataset.service || '';
        const dialogForm = bookingDialog.querySelector('form');
        preselectService(dialogForm, serviceName);

        const confirmation = bookingDialog.querySelector('.booking-confirmation');
        if (confirmation) confirmation.hidden = true;
        if (dialogForm) dialogForm.hidden = false;

        if (typeof bookingDialog.showModal === 'function') {
          bookingDialog.showModal();
        } else {
          // Fallback: scroll to inline booking form
          const inlineBooking = document.getElementById('book');
          preselectService(inlineBooking?.querySelector('form'), serviceName);
          inlineBooking?.scrollIntoView();
        }
      });
    });

    closeDialogButtons.forEach((btn) => {
      btn.addEventListener('click', () => bookingDialog.close());
    });

    bookingDialog.addEventListener('click', (event) => {
      if (event.target === bookingDialog) {
        bookingDialog.close();
      }
    });
  }

  /* --------------------------------------------------------------------------
     6. Copy Studio Address Button
     -------------------------------------------------------------------------- */
  const copyAddressBtn = document.getElementById('copy-address-btn');
  const copyFeedback = document.getElementById('copy-feedback');

  if (copyAddressBtn && copyFeedback) {
    copyAddressBtn.addEventListener('click', async () => {
      const addressText =
        'Mahila Parlour, No. 42, TSR Big Street, Near Adi Kumbeswarar Temple Arch, Kumbakonam, Tamil Nadu 612001';
      try {
        await navigator.clipboard.writeText(addressText);
        copyFeedback.textContent = 'Address copied to clipboard.';
      } catch {
        copyFeedback.textContent = 'TSR Big Street, Kumbakonam 612001 (ready to copy).';
      }
      setTimeout(() => {
        copyFeedback.textContent = '';
      }, 4000);
    });
  }

  /* --------------------------------------------------------------------------
     7. Accessible Form Validation (:user-invalid + ARIA live announcer)
     -------------------------------------------------------------------------- */
  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.classList.add('visually-hidden');
  document.body.append(announcer);

  let announceTimer;
  let announcedField;

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy
      .querySelectorAll('[role="img"][aria-label]')
      .forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(error);
    }, 500);
  };

  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const dirtyState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();

  const isFieldInvalid = (el) => {
    if (supportsUserInvalid) return el.matches(':user-invalid');
    const state = dirtyState.get(el);
    return Boolean(state?.hasBlurred && !el.validity.valid);
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea')) return;

    if (!supportsUserInvalid) {
      const state = dirtyState.get(el);
      if (state?.hasBlurred) {
        const valid = el.validity.valid;
        el.classList.toggle('user-invalid-fallback', !valid);
        el.classList.toggle('user-valid-fallback', valid);
      }
    }

    const invalid = isFieldInvalid(el);
    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  };

  document.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

  document.addEventListener(
    'blur',
    (e) => {
      const el = e.target;
      if (!supportsUserInvalid && el.matches?.('input, select, textarea')) {
        const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
        state.hasBlurred = true;
        dirtyState.set(el, state);
      }
      syncAria(el, true);
    },
    true
  );

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.matches?.('input, select, textarea')) {
      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(el, state);
    }
    if (el.hasAttribute?.('aria-invalid')) syncAria(el);
  });

  document.addEventListener(
    'change',
    (e) => {
      const el = e.target;
      if (!supportsUserInvalid && el.matches?.('input, select, textarea')) {
        dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
      }
      syncAria(el, true);
    },
    true
  );

  document.addEventListener(
    'invalid',
    (e) => {
      const el = e.target;
      if (!supportsUserInvalid && el.matches?.('input, select, textarea')) {
        dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
      }
      announced.add(el);
      syncAria(el);
    },
    true
  );

  document.addEventListener(
    'reset',
    (e) => {
      setTimeout(() => {
        [...(e.target.elements || [])].forEach((el) => {
          dirtyState.delete(el);
          el.classList?.remove('user-invalid-fallback', 'user-valid-fallback');
          syncAria(el);
        });
      });
    },
    true
  );

  /* --------------------------------------------------------------------------
     8. Booking Form Submission & Minimum Date Initialization
     -------------------------------------------------------------------------- */
  const todayISO = new Date().toISOString().split('T')[0];
  document.querySelectorAll('input[type="date"]').forEach((dateInput) => {
    dateInput.min = todayISO;
  });

  document.querySelectorAll('.booking-form').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        const firstInvalid = form.querySelector(':invalid');
        firstInvalid?.focus();
        return;
      }

      const data = new FormData(form);
      const guestName = String(data.get('name') || 'Guest').trim();
      const service = String(data.get('service') || 'Salon Appointment');
      const date = String(data.get('date') || 'your preferred day');
      const slot = String(data.get('slot') || 'preferred time');

      const container = form.parentElement;
      const confirmation = container?.querySelector('.booking-confirmation');
      if (confirmation) {
        const summary = confirmation.querySelector('.confirmation-summary');
        if (summary) {
          summary.textContent = `Thank you, ${guestName}. Your request for ${service} on ${date} (${slot}) at Mahila Parlour, TSR Big Street, Kumbakonam has been noted. Our studio desk will confirm shortly on your phone.`;
        }
        confirmation.hidden = false;
        if (form.closest('dialog')) {
          form.hidden = true;
        }
        confirmation.focus?.();
      }

      form.reset();
    });
  });

  document.querySelectorAll('[data-book-another]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const container = btn.closest('.dialog-inner, .booking-card');
      const form = container?.querySelector('.booking-form');
      const confirmation = container?.querySelector('.booking-confirmation');
      if (confirmation) confirmation.hidden = true;
      if (form) {
        form.hidden = false;
        form.querySelector('input, select')?.focus();
      }
    });
  });
})();
