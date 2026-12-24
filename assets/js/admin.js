/**
 * Ashbi Mega Menu — Admin Builder
 */
(function ($) {
	'use strict';

	var S = abmmAdmin.strings;
	var wpI18n = (window.wp && window.wp.i18n) || {};
	var __ = wpI18n.__ || function (text) { return text; };
	var _n = wpI18n._n || function (single, plural, number) { return number === 1 ? single : plural; };
	var sprintf = wpI18n.sprintf || function (format) {
		var args = Array.prototype.slice.call(arguments, 1);
		var next = 0;
		return String(format).replace(/%(\d+\$)?[sd]/g, function (match, position) {
			return String(position ? args[parseInt(position, 10) - 1] : args[next++]);
		});
	};
	var state = {
		menuId: '',
		menu: null,
		editingItemIndex: -1,
		editingCatIndex: -1,
		iconTarget: null, // { type: 'cat'|'link', catIndex, linkIndex }
		wpLink: null, // { $url, $text }
		savedSnapshot: '',
		trackingChanges: false,
		loadFailed: false,
		isSaving: false,
		saveState: 'saved',
		saveMessage: '',
		serverRevision: '',
		draftTimer: null,
		draftConflict: false,
		pendingExitUrl: '',
		previewViewport: 'desktop',
		previewDrill: 'root',
		previewItemId: null,
		previewCategoryId: '',
		previewMobileOpen: false,
		builderSection: 'content',
		builderPanelOpener: null,
		megaEditorOpener: null,
		activeModal: '',
		modalOpener: null,
		history: { stack: [], index: -1, timer: null, applying: false },
	};

	function uid() {
		return 'id_' + Math.random().toString(36).slice(2, 9);
	}

	function duplicateMenuItem(item) {
		var copy = JSON.parse(JSON.stringify(item || {}));
		copy.id = uid();
		/* translators: %s: name of the copied menu item. */
		copy.label = sprintf(__('%s copy', 'ashbi-mega-menu'), String(copy.label || __('Menu item', 'ashbi-mega-menu')).trim());
		(copy.links || []).forEach(function (link) { link.id = uid(); });
		(copy.categories || []).forEach(function (category) {
			category.id = uid();
			(category.groups || []).forEach(function (group) {
				group.id = uid();
				(group.links || []).forEach(function (link) { link.id = uid(); });
			});
		});
		return copy;
	}

	// A URL field with the WordPress link picker. Pass `optionsLink` to add the
	// link options popover (new tab, rel, classes) as a third control.
	function wpLinkFieldHtml(urlValue, urlClass, textSelector, disabled, optionsLink) {
		return (
			'<div class="abmm-wp-link' + (optionsLink ? ' has-link-options' : '') + '">' +
			'<input type="text" class="' +
			esc(urlClass) +
			' abmm-url-field" value="' +
			esc(urlValue || '') +
			'" placeholder="' +
			esc(S.linkUrl) +
			'"' +
			(disabled ? ' disabled' : '') +
			' />' +
			'<button type="button" class="button abmm-pick-url" aria-label="' + esc(S.selectLink) + '" title="' +
			esc(S.selectLink) +
			'"' +
			(disabled ? ' disabled' : '') +
			(textSelector ? ' data-abmm-text-sel="' + esc(textSelector) + '"' : '') +
			'>' +
			'<span class="dashicons dashicons-admin-links" aria-hidden="true"></span>' +
			'</button>' +
			(optionsLink ? linkOptionsHtml(optionsLink === true ? {} : optionsLink) : '') +
			'</div>'
		);
	}

	var popoverSeq = 0;

	function linkHasOptions(link) {
		return !!(link && (link.target === '_blank' || String(link.rel || '').trim() || String(link.class || '').trim() || link.no_link === true));
	}

	// An owner can say a row has no link on purpose. A real address always wins.
	function hasNoLinkOnPurpose(link) {
		var url = String((link && link.url) || '').trim();
		return !!(link && link.no_link === true && (!url || url === '#'));
	}

	function noLinkFieldHtml(link) {
		return (
			'<label class="abmm-popover__check"><input type="checkbox" class="abmm-link-no-link"' +
			(link.no_link === true ? ' checked' : '') +
			' /> ' + esc(__('No link on purpose', 'ashbi-mega-menu')) + '</label>' +
			'<p class="abmm-popover__hint">' + esc(__('For a label that should not go anywhere. The checklist stops asking for a link. If you add a link later, it works as usual.', 'ashbi-mega-menu')) + '</p>'
		);
	}

	// Relationship and CSS classes are rarely needed, so they sit behind "More options",
	// which starts open when either has a value: nothing in use is ever out of sight.
	function linkMoreOptionsHtml(link, offerNoLink) {
		link = link || {};
		var inUse = String(link.rel || '').trim() !== '' || String(link.class || '').trim() !== '' || (offerNoLink && link.no_link === true);
		return (
			'<details class="abmm-more-options abmm-popover__more"' + (inUse ? ' open' : '') + '>' +
			'<summary>' + esc(__('More options', 'ashbi-mega-menu')) + '</summary>' +
			'<div class="abmm-more-options__fields">' +
			(offerNoLink ? noLinkFieldHtml(link) : '') +
			'<label class="abmm-popover__field"><span class="abmm-popover__label">' + esc(__('Relationship', 'ashbi-mega-menu')) + '</span><input type="text" class="abmm-link-rel" value="' +
			esc(link.rel || '') +
			'" placeholder="nofollow sponsored" /></label>' +
			'<label class="abmm-popover__field"><span class="abmm-popover__label">' + esc(__('CSS classes', 'ashbi-mega-menu')) + '</span><input type="text" class="abmm-link-class" value="' +
			esc(link.class || '') +
			'" /></label></div></details>'
		);
	}

	// Link options live in a small popover off the URL field, not in a box under every row.
	function linkOptionsHtml(link) {
		link = link || {};
		var id = 'abmm-link-options-' + (++popoverSeq);
		return (
			'<div class="abmm-link-options abmm-popover' + (linkHasOptions(link) ? ' has-options' : '') + '">' +
			'<button type="button" class="abmm-link-options__toggle abmm-popover__toggle" aria-expanded="false" aria-controls="' + id + '" title="' + esc(__('Link options', 'ashbi-mega-menu')) + '">' +
			iconButtonContent('admin-generic', __('Link options', 'ashbi-mega-menu')) +
			'</button>' +
			'<div class="abmm-link-options__panel abmm-popover__panel" id="' + id + '" role="group" aria-label="' + esc(__('Link options', 'ashbi-mega-menu')) + '" hidden>' +
			'<p class="abmm-popover__title" aria-hidden="true">' + esc(__('Link options', 'ashbi-mega-menu')) + '</p>' +
			'<label class="abmm-popover__check"><input type="checkbox" class="abmm-link-target"' +
			(link.target === '_blank' ? ' checked' : '') +
			' /> ' + esc(__('Open in new tab', 'ashbi-mega-menu')) + '</label>' +
			// Only a plain menu item: a dropdown's own page is optional, and the button has its own check.
			linkMoreOptionsHtml(link, link.type === 'link') +
			'</div></div>'
		);
	}

	// A heading link (category panel or column heading) behind one link button.
	function headingLinkPopoverHtml(wrapClass, urlClass, textSelector, link, url) {
		var id = 'abmm-heading-link-' + (++popoverSeq);
		var hasUrl = String(url || '').trim() !== '';
		return (
			'<div class="abmm-heading-link abmm-popover ' + esc(wrapClass) + (hasUrl ? ' has-value' : '') + '">' +
			'<button type="button" class="abmm-heading-link__toggle abmm-popover__toggle" aria-expanded="false" aria-controls="' + id + '" title="' + esc(__('Heading link', 'ashbi-mega-menu')) + '">' +
			iconButtonContent('admin-links', __('Heading link', 'ashbi-mega-menu')) +
			'</button>' +
			'<div class="abmm-heading-link__panel abmm-popover__panel" id="' + id + '" role="group" aria-label="' + esc(__('Heading link', 'ashbi-mega-menu')) + '" hidden>' +
			'<p class="abmm-popover__title" aria-hidden="true">' + esc(__('Heading link', 'ashbi-mega-menu')) + '</p>' +
			'<p class="abmm-popover__hint">' + esc(__('Optional. Makes the heading itself clickable.', 'ashbi-mega-menu')) + '</p>' +
			wpLinkFieldHtml(url || '', urlClass, textSelector, false) +
			'<label class="abmm-popover__check"><input type="checkbox" class="abmm-link-target"' +
			(link && link.target === '_blank' ? ' checked' : '') +
			' /> ' + esc(__('Open in new tab', 'ashbi-mega-menu')) + '</label>' +
			linkMoreOptionsHtml(link) +
			'</div></div>'
		);
	}

	// A re-rendered row starts with its menu closed. Open it without moving focus,
	// so a move can keep focus on the control that was used.
	function revealInRowMenu($control) {
		var $popover = $control.closest('.abmm-row-menu');
		if (!$popover.length) return;
		$('.abmm-popover.is-open').not($popover).each(function () { closePopover($(this), false); });
		$popover.addClass('is-open');
		$popover.find('> .abmm-popover__panel').prop('hidden', false);
		$popover.find('> .abmm-popover__toggle').attr('aria-expanded', 'true');
		placePopover($popover);
	}

	function closePopover($popover, returnFocus) {
		if (!$popover || !$popover.length) return;
		$popover.removeClass('is-open');
		$popover.find('> .abmm-popover__panel').prop('hidden', true);
		var $toggle = $popover.find('> .abmm-popover__toggle').attr('aria-expanded', 'false');
		if (returnFocus) $toggle.trigger('focus');
	}

	// Open upwards when there is no room below, e.g. near the bottom of the inspector.
	function placePopover($popover) {
		$popover.removeClass('is-above');
		var panel = $popover.find('> .abmm-popover__panel')[0];
		if (panel && panel.getBoundingClientRect) {
			var rect = panel.getBoundingClientRect();
			if (rect.height && rect.bottom > window.innerHeight - 8 && rect.top - rect.height > 120) $popover.addClass('is-above');
		}
	}

	function openPopover($popover) {
		$('.abmm-popover.is-open').not($popover).each(function () { closePopover($(this), false); });
		$popover.addClass('is-open');
		var $panel = $popover.find('> .abmm-popover__panel').prop('hidden', false);
		$popover.find('> .abmm-popover__toggle').attr('aria-expanded', 'true');
		placePopover($popover);
		setTimeout(function () {
			$panel.find('input, button, select, textarea').filter(':visible:not(:disabled)').first().trigger('focus');
		}, 0);
	}

	// Popovers follow the disclosure pattern: the button toggles, Escape closes
	// and returns focus, and clicking or tabbing away closes.
	function initPopovers() {
		$(document).on('click', '.abmm-popover__toggle', function (event) {
			event.preventDefault();
			var $popover = $(this).closest('.abmm-popover');
			if ($popover.hasClass('is-open')) closePopover($popover, false);
			else openPopover($popover);
		});
		// "More options" makes the panel taller, so check it still fits.
		$(document).on('click', '.abmm-popover .abmm-more-options > summary', function () {
			var $popover = $(this).closest('.abmm-popover');
			setTimeout(function () { placePopover($popover); }, 0);
		});
		// Bound below the document so stopping propagation keeps the sheet's own
		// Escape handler (on the document) from closing the whole sheet.
		$('#abmm-builder').on('keydown', '.abmm-popover', function (event) {
			if (event.key !== 'Escape' || !$(this).hasClass('is-open') || wordpressDialogIsOpen()) return;
			event.preventDefault();
			// Escape closes only the popover, not the sheet or dialog around it.
			event.stopPropagation();
			closePopover($(this), true);
		});
		$(document).on('focusout', '.abmm-popover.is-open', function (event) {
			var popover = this;
			var next = event.relatedTarget;
			if (!next || $.contains(popover, next) || wordpressDialogIsOpen()) return;
			closePopover($(popover), false);
		});
		$(document).on('mousedown', function (event) {
			if (wordpressDialogIsOpen()) return;
			$('.abmm-popover.is-open').each(function () {
				if (!$.contains(this, event.target)) closePopover($(this), false);
			});
		});
		$(document).on('input change', '.abmm-link-options input', function () {
			var $popover = $(this).closest('.abmm-link-options');
			$popover.toggleClass('has-options', $popover.find('.abmm-link-target').is(':checked') ||
				String($popover.find('.abmm-link-rel').val() || '').trim() !== '' ||
				String($popover.find('.abmm-link-class').val() || '').trim() !== '' ||
				$popover.find('.abmm-link-no-link').is(':checked'));
		});
		$(document).on('input change', '.abmm-link-edit input', function () {
			syncLinkChip($(this).closest('.abmm-link-edit'));
		});
		$(document).on('input change', '.abmm-heading-link .abmm-url-field', function () {
			$(this).closest('.abmm-heading-link').toggleClass('has-value', String($(this).val() || '').trim() !== '');
		});
	}

	// "More actions" menu in the top bar (Export and help).
	function initMoreMenu() {
		var $wrap = $('.abmm-more-menu');
		if (!$wrap.length) return;
		var $toggle = $wrap.find('.abmm-more-menu__toggle');
		var $list = $wrap.find('.abmm-more-menu__list');
		function items() { return $list.find('[role="menuitem"]'); }
		function close(returnFocus) {
			$list.prop('hidden', true);
			$wrap.removeClass('is-open');
			$toggle.attr('aria-expanded', 'false');
			if (returnFocus) $toggle.trigger('focus');
		}
		function open(focusLast) {
			$list.prop('hidden', false);
			$wrap.addClass('is-open');
			$toggle.attr('aria-expanded', 'true');
			var $items = items();
			($items.length ? $items.eq(focusLast ? $items.length - 1 : 0) : $toggle).trigger('focus');
		}
		$toggle.on('click', function () {
			if ($wrap.hasClass('is-open')) close(false);
			else open(false);
		});
		$toggle.on('keydown', function (event) {
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				open(event.key === 'ArrowUp');
			}
		});
		$list.on('keydown', function (event) {
			var $items = items();
			var index = $items.index(document.activeElement);
			if (event.key === 'Escape') {
				event.preventDefault();
				event.stopPropagation();
				close(true);
			} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				index = (index + (event.key === 'ArrowDown' ? 1 : -1) + $items.length) % $items.length;
				$items.eq(index).trigger('focus');
			} else if (event.key === 'Home' || event.key === 'End') {
				event.preventDefault();
				$items.eq(event.key === 'Home' ? 0 : $items.length - 1).trigger('focus');
			} else if (event.key === 'Tab') {
				close(false);
			}
		});
		$list.on('click', '[role="menuitem"]', function () { close(true); });
		$(document).on('mousedown', function (event) {
			if ($wrap.hasClass('is-open') && !$.contains($wrap[0], event.target)) close(false);
		});
	}

	function readLinkOptions($scope, link) {
		link.target = $scope.find('.abmm-link-target').is(':checked') ? '_blank' : '';
		link.rel = $scope.find('.abmm-link-rel').val() || '';
		link.class = $scope.find('.abmm-link-class').val() || '';
		var $noLink = $scope.find('.abmm-link-no-link');
		if ($noLink.length) {
			if ($noLink.is(':checked')) link.no_link = true;
			else delete link.no_link;
		}
	}

	function initWpLink() {
		$(document).on('click', '.abmm-pick-url', function (e) {
			e.preventDefault();
			e.stopPropagation();
			if ($(this).prop('disabled')) return;

			var $btn = $(this);
			var $wrap = $btn.closest('.abmm-wp-link');
			var $url = $wrap.find('.abmm-url-field').first();
			var $text = null;

			if ($btn.data('abmm-text')) {
				$text = $($btn.data('abmm-text'));
			} else if ($btn.data('abmm-text-sel')) {
				var $row = $btn.closest('.abmm-link-row, .abmm-nav-item-row');
				$text = $row.find($btn.data('abmm-text-sel')).first();
			} else {
				var $rowFallback = $btn.closest('.abmm-link-row, .abmm-nav-item-row');
				$text = $rowFallback.find('.abmm-link-label, .abmm-nav-label').first();
			}

			openWpLink($url, $text.length ? $text : null);
		});

		// Capture-phase so we run before core wplink handlers.
		document.addEventListener(
			'click',
			function (e) {
				var submit = e.target && e.target.closest ? e.target.closest('#wp-link-submit') : null;
				if (!submit || !state.wpLink) return;

				e.preventDefault();
				e.stopImmediatePropagation();

				var urlInput = document.getElementById('wp-link-url');
				var textInput = document.getElementById('wp-link-text');
				var url = urlInput ? urlInput.value : '';
				var text = textInput ? textInput.value : '';

				if (state.wpLink.$url && state.wpLink.$url.length) {
					state.wpLink.$url.val(url).trigger('input').trigger('change');
				}
				if (text && state.wpLink.$text && state.wpLink.$text.length) {
					state.wpLink.$text.val(text).trigger('input').trigger('change');
				}

				if (typeof wpLink !== 'undefined' && wpLink.close) {
					wpLink.close();
				}
				state.wpLink = null;
			},
			true
		);

		$(document).on('wplink-close', function () {
			state.wpLink = null;
		});
	}

	function openWpLink($url, $text) {
		if (typeof wpLink === 'undefined' || !wpLink.open) {
			setStatus(__('The WordPress link dialog is not available.', 'ashbi-mega-menu'), true);
			return;
		}

		state.wpLink = { $url: $url, $text: $text || null };

		if (!$('#abmm-wplink-textarea').length) {
			$('body').append(
				'<textarea id="abmm-wplink-textarea" style="display:none;" aria-hidden="true"></textarea>'
			);
		}

		window.wpActiveEditor = 'abmm-wplink-textarea';
		wpLink.open(
			'abmm-wplink-textarea',
			($url && $url.val()) || '',
			($text && $text.val()) || ''
		);

		setTimeout(function () {
			var urlEl = document.getElementById('wp-link-url');
			var textEl = document.getElementById('wp-link-text');
			if (urlEl && $url) urlEl.value = $url.val() || '';
			if (textEl && $text) textEl.value = $text.val() || '';
			if (urlEl) urlEl.focus();
		}, 50);
	}

	function getMenu() {
		return state.menu;
	}

	function captureSavedState() {
		syncSettingsFromForm();
		state.savedSnapshot = JSON.stringify(getMenu());
		state.trackingChanges = true;
		updateSaveState('saved', S.savedState);
		resetHistory();
	}

	/* ---------------------------------------------------------------------
	 * Undo and redo for this editing session (content and design).
	 * Every change ends in markDirtyState(); a pause of 400ms makes one step,
	 * so typing a label is one undo, not one per letter.
	 * ------------------------------------------------------------------- */
	var HISTORY_LIMIT = 100;

	function resetHistory() {
		var h = state.history;
		clearTimeout(h.timer);
		h.stack = [JSON.stringify(getMenu())];
		h.index = 0;
		renderHistoryButtons();
	}

	function scheduleHistory() {
		var h = state.history;
		if (h.applying || h.index < 0) return;
		clearTimeout(h.timer);
		h.timer = setTimeout(recordHistory, 400);
	}

	function recordHistory() {
		var h = state.history;
		var snapshot = JSON.stringify(getMenu());
		if (snapshot === h.stack[h.index]) return;
		h.stack = h.stack.slice(0, h.index + 1);
		h.stack.push(snapshot);
		if (h.stack.length > HISTORY_LIMIT) h.stack.shift();
		h.index = h.stack.length - 1;
		renderHistoryButtons();
	}

	function stepHistory(delta) {
		var h = state.history;
		// Finish a step that is still waiting for its pause first.
		if (h.timer) { clearTimeout(h.timer); h.timer = null; recordHistory(); }
		var next = h.index + delta;
		if (next < 0 || next >= h.stack.length) return false;
		h.index = next;
		h.applying = true;
		try {
			if (state.editingItemIndex >= 0) closeMegaEditor();
			state.menu = JSON.parse(h.stack[next]);
			populateFormFromMenu();
			renderNavItems();
			renderPreview();
		} finally {
			h.applying = false;
		}
		renderHistoryButtons();
		setStatus(delta < 0 ? __('Undone.', 'ashbi-mega-menu') : __('Redone.', 'ashbi-mega-menu'), false);
		return true;
	}

	function renderHistoryButtons() {
		var h = state.history;
		$('.abmm-undo').prop('disabled', h.index <= 0);
		$('.abmm-redo').prop('disabled', h.index < 0 || h.index >= h.stack.length - 1);
	}

	function initHistory() {
		$('.abmm-undo').on('click', function () { stepHistory(-1); });
		$('.abmm-redo').on('click', function () { stepHistory(1); });
		$(document).on('keydown.abmmHistory', function (event) {
			if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
			var key = String(event.key).toLowerCase();
			var redo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
			var undo = key === 'z' && !event.shiftKey;
			if (!undo && !redo) return;
			// Text fields keep the browser's own undo for what is being typed.
			var target = event.target;
			if (target && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName))) return;
			if (!$('#abmm-builder').length || $('.abmm-modal:visible, #wp-link-wrap:visible').length) return;
			if (stepHistory(undo ? -1 : 1)) event.preventDefault();
		});
		renderHistoryButtons();
	}

	function hasUnsavedChanges() {
		if (!state.trackingChanges || state.loadFailed) return false;
		syncSettingsFromForm();
		return JSON.stringify(getMenu()) !== state.savedSnapshot;
	}

	function updateSaveState(status, message) {
		state.saveState = status;
		state.saveMessage = message || '';
		renderSaveState();
	}

	function menuIsPlaced() {
		return String($('#abmm-builder').attr('data-menu-placed')) === '1';
	}

	// The count on the page can be out of date. A menu reported as not placed may be
	// live, so ask again rather than drop the warning on the Save button.
	function refreshPlacedState() {
		var $builder = $('#abmm-builder');
		if (!state.menuId || $builder.attr('data-menu-placed') !== '0') return;
		$.post(abmmAdmin.ajaxUrl, { action: 'abmm_menu_references', nonce: abmmAdmin.nonce, menu_id: state.menuId }).done(function (res) {
			if (!res || !res.success || !(Number((res.data || {}).known) > 0)) return;
			$builder.attr('data-menu-placed', '1');
			$('.abmm-placement-state').text(__('Found on your site. Every save updates it there right away.', 'ashbi-mega-menu'));
			renderSaveState();
			renderReadiness();
		});
	}

	function renderSaveState() {
		var $el = $('.abmm-save-status');
		if (!$el.length || state.loadFailed) return;
		$el.empty()
			.removeClass('is-error is-dirty is-saving is-saved')
			.addClass('is-visible is-' + state.saveState)
			.attr('role', state.saveState === 'failed' ? 'alert' : 'status');
		$('<span class="abmm-save-status__message" />').text(state.saveMessage).appendTo($el);
		// Saving is publishing, so say where. Theme templates and PHP cannot be detected.
		if (state.saveState === 'saved') {
			var placed = menuIsPlaced();
			$el.append(' ');
			$('<span class="abmm-save-status__placement" />')
				.toggleClass('is-live', placed)
				.text(placed ? __('Live where placed', 'ashbi-mega-menu') : __('No placement found', 'ashbi-mega-menu'))
				.attr('title', placed
					? __('Found on your site. Every save updates it there right away.', 'ashbi-mega-menu')
					: __('Not found in your pages, widgets or page builder content. Placements in theme templates or PHP cannot be detected.', 'ashbi-mega-menu'))
				.appendTo($el);
			if (state.cacheNote) {
				$el.append(' ');
				$('<span class="abmm-save-status__cache" />').text(state.cacheNote).appendTo($el);
			}
		}
		// A conflict cannot be fixed by retrying; the draft recovery panel offers reload instead.
		if (state.saveState === 'failed' && !state.draftConflict) {
			$('<button type="button" class="button-link abmm-retry-save" />')
				.text(S.retrySave)
				.on('click', saveMenu)
				.appendTo($el);
		}
		renderSaveButton();
	}

	var SAVE_SHORTCUT = /Mac|iPhone|iPad/.test((window.navigator && window.navigator.platform) || '') ? '\u2318S' : 'Ctrl+S';

	// Ctrl/Cmd + S saves the menu instead of the browser saving the page.
	function initSaveShortcut() {
		$(document).on('keydown.abmmSave', function (event) {
			if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
			if (String(event.key).toLowerCase() !== 's') return;
			var $button = $('.abmm-save-menu').first();
			if (!$button.length) return;
			event.preventDefault();
			if (state.isSaving || state.loadFailed || $button.prop('disabled')) return;
			$button.trigger('click');
		});
	}

	// With nothing to save the button settles into a quiet "Saved" state;
	// any change turns it back into the primary action.
	function renderSaveButton() {
		var $button = $('.abmm-save-menu');
		if (!$button.length) return;
		var saved = state.saveState === 'saved';
		var saving = state.saveState === 'saving';
		// A placed menu goes live on save, so its button says so.
		var placed = menuIsPlaced();
		var label = saving ? __('Saving…', 'ashbi-mega-menu') : (saved ? __('Saved', 'ashbi-mega-menu') : (placed ? __('Save and update site', 'ashbi-mega-menu') : __('Save changes', 'ashbi-mega-menu')));
		// Update the children in place: rebuilding them between mousedown and
		// mouseup (a field's blur changes the save state) would drop the click.
		var $icon = $button.children('.dashicons');
		var $label = $button.children('.abmm-save-menu__label');
		if (!$icon.length || !$label.length) {
			$button.empty();
			$icon = $('<span class="dashicons dashicons-yes" aria-hidden="true"></span>').appendTo($button);
			$label = $('<span class="abmm-save-menu__label" />').appendTo($button);
		}
		$button.toggleClass('is-saved', saved).toggleClass('is-saving', saving);
		$icon.prop('hidden', !saved);
		// Only touch the text when it changes: replacing the text node under the
		// pointer makes WebKit drop the click.
		if ($label.text() !== label) $label.text(label);
		/* translators: %s: keyboard shortcut, such as Ctrl+S. */
		var saveTitle = sprintf(__('Save this menu (%s)', 'ashbi-mega-menu'), SAVE_SHORTCUT);
		$button.attr('title', saved ? __('All changes are saved', 'ashbi-mega-menu') : saveTitle);
		$button.attr('aria-keyshortcuts', 'Control+S Meta+S');
	}

	function markDirtyState() {
		if (!state.trackingChanges || state.loadFailed) return;
		scheduleHistory();
		var dirty = hasUnsavedChanges();
		if (dirty) scheduleLocalDraft();
		if (state.isSaving || state.draftConflict) return;
		if (dirty) {
			state.cacheNote = '';
			updateSaveState('dirty', S.unsavedState);
		} else {
			updateSaveState('saved', S.savedState);
			// Changes undone by hand leave nothing to recover. Only a draft written on
			// this visit goes: one found on arrival still waits for its owner's choice.
			if (state.writtenDraft) {
				clearTimeout(state.draftTimer);
				removeLocalDraft(state.writtenDraft);
				state.writtenDraft = null;
			}
		}
	}

	function localDraftKey() {
		return 'abmmDraft:' + state.menuId;
	}

	function scheduleLocalDraft() {
		clearTimeout(state.draftTimer);
		state.draftTimer = setTimeout(persistLocalDraft, 250);
	}

	function persistLocalDraft() {
		if (!state.menuId || state.loadFailed || !hasUnsavedChanges()) return;
		var raw = JSON.stringify({ revision: state.serverRevision, menu: getMenu(), updated: Date.now() });
		var previous = state.writtenDraft;
		// A shared draft may belong to another tab. Keep this tab’s copy in
		// session storage when the shared slot is already occupied.
		var stores = previous && previous.storage === 'sessionStorage'
			? ['sessionStorage', 'localStorage'] : ['localStorage', 'sessionStorage'];
		state.draftStoreFailed = !stores.some(function (name) {
			try {
				var storage = window[name];
				var current = storage.getItem(localDraftKey());
				if (current !== null && (!previous || previous.storage !== name || previous.raw !== current)) return false;
				storage.setItem(localDraftKey(), raw);
				state.writtenDraft = { storage: name, raw: raw };
				return true;
			} catch (error) {
				return false;
			}
		});
	}

	function removeLocalDraft(draft) {
		if (!draft || !draft.storage) return;
		try {
			var storage = window[draft.storage];
			if (storage.getItem(localDraftKey()) === draft.raw) storage.removeItem(localDraftKey());
		} catch (error) {
			// Storage may have become unavailable.
		}
	}

	function readLocalDraft() {
		var names = ['sessionStorage', 'localStorage'];
		for (var index = 0; index < names.length; index++) {
			var name = names[index];
			try {
				var raw = window[name].getItem(localDraftKey());
				var draft = raw && JSON.parse(raw);
				if (draft && validateBuilderMenu(draft.menu) && JSON.stringify(draft.menu) !== state.savedSnapshot) {
					draft.storage = name;
					draft.raw = raw;
					return draft;
				}
			} catch (error) {
				// The other storage area may still hold a usable draft.
			}
		}
		return null;
	}

	function recoveryDraft() {
		if (!state.saveConflict) return readLocalDraft();
		syncSettingsFromForm();
		return { revision: state.serverRevision, menu: JSON.parse(JSON.stringify(getMenu())) };
	}

	function checkLocalDraft() {
		var draft = recoveryDraft();
		if (!draft || !validateBuilderMenu(draft.menu) || JSON.stringify(draft.menu) === state.savedSnapshot) return;
		var loadedRevision = state.serverRevision;
		var conflict = state.draftConflict || draft.revision !== loadedRevision;
		$('#abmm-draft-recovery').prop('hidden', false);
		/* translators: %s: date and time the draft was last changed. */
		$('.abmm-draft-recovery__age').text(draft.updated ? sprintf(__('Unsaved changes from %s.', 'ashbi-mega-menu'), new Date(draft.updated).toLocaleString()) : '');
		$('.abmm-draft-recovery__message').text(
			conflict
				? S.draftStale
				: S.draftAvailable
		);
		$('.abmm-restore-draft').off('click').on('click', function () {
			state.menu = draft.menu;
			if (draft.storage) state.writtenDraft = draft;
			state.draftConflict = conflict;
			$('.abmm-save-menu').prop('disabled', conflict);
			state.serverRevision = draft.revision || state.serverRevision;
			populateFormFromMenu();
			renderNavItems();
			renderPreview();
			$('#abmm-draft-recovery').prop('hidden', !conflict);
			$('.abmm-save-menu').trigger('focus');
		});
		$('.abmm-download-draft').off('click').on('click', function () {
			var local = state.saveConflict ? recoveryDraft() : draft;
			if (local && local.menu) downloadMenuJson(state.menuId + '-local-draft', JSON.stringify(local.menu, null, 2));
		});
		$('.abmm-discard-draft').off('click').on('click', function () {
			var $discard = $(this);
			if ($discard.prop('disabled')) return;
			function finish() {
				clearTimeout(state.draftTimer);
				removeLocalDraft(draft);
				removeLocalDraft(state.writtenDraft);
				state.writtenDraft = null;
				state.draftConflict = false;
				$('.abmm-save-menu').prop('disabled', false);
				$('#abmm-draft-recovery').prop('hidden', true);
				markDirtyState();
				$('#abmm-menu-title').trigger('focus');
			}
			if (!state.saveConflict) {
				if (state.draftConflict) {
					state.menu = JSON.parse(state.savedSnapshot);
					populateFormFromMenu(); renderNavItems(); renderPreview();
				}
				state.serverRevision = loadedRevision;
				finish();
				return;
			}
			// Keep the working copy until the latest revision has loaded successfully.
			syncSettingsFromForm();
			var workingSnapshot = JSON.stringify(getMenu());
			$discard.prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, { action: 'abmm_get_menu', nonce: abmmAdmin.nonce, menu_id: state.menuId }).done(function (res) {
				if (!res || !res.success || !res.data || !res.data.revision || !validateBuilderMenu(res.data.menu)) {
					setStatus(responseMessage(res, S.loadMalformed), true);
					return;
				}
				syncSettingsFromForm();
				if (JSON.stringify(getMenu()) !== workingSnapshot) {
					persistLocalDraft();
					setStatus(S.conflictError, true);
					return;
				}
				state.menu = res.data.menu;
				state.serverRevision = res.data.revision;
				populateFormFromMenu();
				renderNavItems();
				state.saveConflict = false;
				captureSavedState();
				renderPreview();
				finish();
			}).fail(function (xhr) {
				setStatus(requestErrorMessage(xhr, S.loadMalformed), true);
			}).always(function () {
				$discard.prop('disabled', false);
			});
		});
	}

	function menuReadiness(menu) {
		var issues = [];
		if (!String(menu.title || '').trim()) issues.push({ field: 'abmm-menu-title', message: S.checkName });
		var usable = 0;
		var labels = {};
		function usableLink(link) {
			var url = String((link && link.url) || '').trim();
			return !!(link && String(link.label || '').trim() && url && url !== '#');
		}
		(menu.items || []).forEach(function (item, index) {
			var label = String(item.label || '').trim();
			if (!label) {
				issues.push({ field: 'abmm-nav-items', message: S.checkLabel.replace('%s', String(index + 1)) });
			} else {
				var normalizedLabel = label.toLowerCase();
				labels[normalizedLabel] = (labels[normalizedLabel] || 0) + 1;
			}
			if (item.type !== 'mega') {
				if (usableLink(item)) usable++;
				return;
			}
			var usableBefore = usable;
			activeLinkEntries(item, index).forEach(function (entry) { if (usableLink(entry.link)) usable++; });
			if (usable === usableBefore) {
				issues.push({ field: 'abmm-nav-items', item: index, message: S.checkMega.replace('%s', label || S.thisMega) });
			}
		});
		Object.keys(labels).forEach(function (label) {
			if (labels[label] > 1) issues.push({ field: 'abmm-nav-items', message: S.checkDuplicate.replace('%s', label) });
		});
		if (!usable) issues.push({ field: 'abmm-nav-items', message: S.checkDestination });
		if (menu.cta && menu.cta.show && !usableLink(menu.cta)) {
			issues.push({ field: 'abmm-cta-url', message: S.checkCta });
		}
		menuLinkEntries(menu).forEach(function (entry) {
			if (entry.kind === 'cta') return;
			var url = String(entry.link.url || '').trim();
			if ((!url || url === '#') && !hasNoLinkOnPurpose(entry.link)) {
				/* translators: %s: link label. */
				issues.push($.extend(issuePath(entry), { message: sprintf(__('Add a link for "%s", or remove it. It goes nowhere yet.', 'ashbi-mega-menu'), String(entry.link.label || '').trim() || S.untitled) }));
			}
		});
		(menu.items || []).forEach(function (item, index) {
			var card = item.featured || {};
			// The card hides its link text when there is no link, so the text would silently vanish.
			if (item.type === 'mega' && card.show && String(card.title || '').trim() && String(card.label || '').trim() && !usableLink({ label: card.label, url: card.url })) {
				/* translators: %s: mega menu label. */
				issues.push({ field: 'abmm-featured-url', item: index, message: sprintf(__('The featured card in %s has link text but no link. Add a link or clear the text.', 'ashbi-mega-menu'), String(item.label || '').trim() || S.thisMega) });
			}
		});
		(menu.items || []).forEach(function (item) {
			var label = String(item.label || '').trim();
			if (Array.from(label).length > MAX_BAR_LABEL_LENGTH) {
				var shortLabel = Array.from(label).slice(0, 24).join('') + '…';
				issues.push({ field: 'abmm-nav-items', message: (S.checkLong || 'Shorten "%s" so it fits in the menu bar.').replace('%s', shortLabel) });
			}
		});
		var brand = menu.brand || {};
		if (brand.show) {
			if (!String(brand.logo_url || '').trim() && !String(brand.logo_dark_url || '').trim() && !String(brand.title || '').trim()) {
				issues.push({ field: 'abmm-brand-title', message: S.checkBrand || 'Add a logo image or site title, or turn off "Show logo".' });
			} else if (looksLikeBrokenUrl(brand.logo_url) || looksLikeBrokenUrl(brand.logo_dark_url)) {
				issues.push({ field: 'abmm-brand-logo-url', message: S.checkLogo || 'Check the logo image link. It does not look like a web address.' });
			}
		}
		var samples = menuLinkEntries(menu).filter(function (entry) { return /#abmm-sample$/.test(String(entry.link.url || '').trim()); });
		if (samples.length) {
			/* translators: %d: number of template links. */
			issues.push($.extend(issuePath(samples[0]), { message: sprintf(_n('Replace %d sample link with your own page.', 'Replace %d sample links with your own pages.', samples.length, 'ashbi-mega-menu'), samples.length) }));
		}
		menuLinkEntries(menu).forEach(function (entry) {
			if (looksLikeBrokenUrl(entry.link.url)) {
				issues.push($.extend(issuePath(entry), { message: (S.checkUrl || 'Check the link for "%s". It does not look like a web address.').replace('%s', String(entry.link.label || '')) }));
			}
		});
		return { ready: !issues.length, issues: issues };
	}

	// Keep in sync with ABMM_Data::MAX_BAR_LABEL_LENGTH.
	var MAX_BAR_LABEL_LENGTH = 40;

	// The links a mega item's chosen layout shows, with where each one lives. A
	// layout switch keeps the other layout's links stored, but visitors never see them.
	// Keep in sync with ABMM_Data::active_item_links().
	function activeLinkEntries(item, itemIndex) {
		var entries = [];
		if (item.mega_style === 'features') {
			(item.links || []).forEach(function (link, linkIndex) {
				entries.push({ kind: 'feature', link: link, item: itemIndex, linkIndex: linkIndex });
			});
			return entries;
		}
		(item.categories || []).forEach(function (cat, catIndex) {
			(cat.groups || []).forEach(function (group, groupIndex) {
				(group.links || []).forEach(function (link, linkIndex) {
					entries.push({ kind: 'group', link: link, item: itemIndex, cat: catIndex, group: groupIndex, linkIndex: linkIndex });
				});
			});
		});
		return entries;
	}

	function menuLinkEntries(menu) {
		var entries = [];
		(menu.items || []).forEach(function (item, itemIndex) {
			if (item.type !== 'mega') { entries.push({ kind: 'top', link: item, item: itemIndex }); return; }
			entries = entries.concat(activeLinkEntries(item, itemIndex));
		});
		if (menu.cta && menu.cta.show) entries.push({ kind: 'cta', link: menu.cta });
		return entries;
	}

	function issuePath(entry) {
		var issue = { field: entry.kind === 'cta' ? 'abmm-cta-url' : 'abmm-nav-items', kind: entry.kind };
		['item', 'cat', 'group', 'linkIndex'].forEach(function (key) {
			if (typeof entry[key] === 'number') issue[key] = entry[key];
		});
		return issue;
	}

	// Plain text such as "about" is saved as http://about; flag it before it ships.
	// Mirrors ABMM_Data::looks_like_broken_url(), plus unsaved text with no scheme.
	function looksLikeBrokenUrl(url) {
		url = String(url || '').trim();
		if (!url || /^[#\/?]/.test(url) || /^(mailto|tel|sms):/i.test(url)) return false;
		var match = /^https?:\/\/([^\/?#:]*)/i.exec(url);
		var host;
		if (match) {
			try { host = decodeURIComponent(match[1]).toLowerCase(); } catch (e) { host = match[1].toLowerCase(); }
		} else if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
			return false;
		} else {
			host = url.split(/[\/?#]/)[0].toLowerCase();
		}
		return !host || host.indexOf(' ') !== -1 || (host.indexOf('.') === -1 && host !== 'localhost');
	}

	function renderReadiness() {
		if (!state.menu) return;
		var result = menuReadiness(getMenu());
		var $list = $('.abmm-readiness-issues').empty();
		var placed = String($('#abmm-builder').attr('data-menu-placed')) === '1';
		var count = result.issues.length;
		var summary;
		if (result.ready) {
			summary = placed ? __('No problems found.', 'ashbi-mega-menu') : S.checkPassed;
		} else if (placed) {
			/* translators: %d: number of checklist items still to fix. */
			summary = sprintf(_n('%d thing to fix on this menu.', '%d things to fix on this menu.', count, 'ashbi-mega-menu'), count);
		} else {
			/* translators: %d: number of checklist items still to fix. */
			summary = sprintf(_n('%d thing to fix before you place this menu.', '%d things to fix before you place this menu.', count, 'ashbi-mega-menu'), count);
		}
		$('.abmm-readiness-summary')
			.text(summary)
			.toggleClass('is-ready', result.ready);
		result.issues.forEach(function (issue) {
			$('<li><button type="button" class="button-link"></button></li>')
				.find('button').text(issue.message).attr('data-field', issue.field).attr('data-item', typeof issue.item === 'number' ? issue.item : null).data('issue', issue).end()
				.appendTo($list);
		});
		// The checklist lives on the Place step: keep its count visible from the others.
		$('[data-abmm-workflow="help"]').each(function () {
			var $count = $(this).children('.abmm-issue-count');
			if (result.ready) { $count.remove(); return; }
			if (!$count.length) $count = $('<span class="abmm-issue-count" />').appendTo(this);
			/* translators: %d: number of checklist items still to fix. */
			$count.text(result.issues.length).attr('title', sprintf(_n('%d checklist item to fix', '%d checklist items to fix', result.issues.length, 'ashbi-mega-menu'), result.issues.length));
		});
		// The shortcode is always available; a draft only gets a reminder.
		$('.abmm-placement-panel').toggleClass('is-draft', !result.ready);
		var placementHint = hasUnsavedChanges() || state.draftConflict ? S.placementUnsaved :
			(!result.ready && S.placementDraft ? S.placementDraft : '');
		$('.abmm-placement-save-hint').text(placementHint).prop('hidden', !placementHint);
		// Content shows a tick once the saved menu passes its checklist.
		$('[data-abmm-workflow="content"]').toggleClass('is-done', result.ready && !hasUnsavedChanges());
		setBuilderSection(state.builderSection);
	}

	// The stepper is the only navigation: each step opens its own panel.
	var BUILDER_STEPS = ['content', 'design', 'help', 'verify'];

	function setBuilderSection(section) {
		section = BUILDER_STEPS.indexOf(section) !== -1 ? section : 'content';
		state.builderSection = section;
		$('.abmm-builder-section-group').each(function () {
			var $panel = $(this);
			$panel.prop('hidden', $panel.data('abmm-builder-section-panel') !== section);
		});
		var titles = {
			content: __('Content', 'ashbi-mega-menu'),
			design: __('Design', 'ashbi-mega-menu'),
			help: __('Place', 'ashbi-mega-menu'),
			verify: __('Check', 'ashbi-mega-menu'),
		};
		$('#abmm-builder-sidebar .abmm-builder-sidebar__mobile-head strong').text(titles[section]);
		$('[data-abmm-workflow]').attr('aria-current', 'false').filter('[data-abmm-workflow="' + section + '"]').attr('aria-current', 'step');
	}

	function initBuilderSections() {
		// "Place" on the dashboard links straight to the Place step, and so does the
		// card's "N issues" pill: the checklist is the first thing on it.
		var hash = window.location.hash;
		if (hash === '#placement') state.builderSection = 'help';
		if (hash === '#abmm-readiness-panel') state.builderSection = 'help';
		if (hash === '#abmm-verification-panel') state.builderSection = 'verify';
		$('[data-abmm-workflow]').on('click', function () {
			var step = String($(this).attr('data-abmm-workflow') || 'content');
			setBuilderSection(step);
			if (builderPanelIsNarrow()) openBuilderPanel(this);
			if (step === 'verify') $('#abmm-verification-panel').trigger('focus');
		});
		$('[data-abmm-workflow]').on('keydown', function (event) {
			var keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
			if (keys.indexOf(event.key) === -1) return;
			event.preventDefault();
			var $steps = $('[data-abmm-workflow]');
			var index = $steps.index(this);
			if (event.key === 'Home') index = 0;
			else if (event.key === 'End') index = $steps.length - 1;
			else index = (index + (event.key === 'ArrowRight' ? 1 : -1) + $steps.length) % $steps.length;
			var $next = $steps.eq(index);
			setBuilderSection(String($next.attr('data-abmm-workflow') || 'content'));
			$next.trigger('focus');
		});
		setBuilderSection(state.builderSection);
		if (hash === '#abmm-readiness-panel') {
			var $checklist = $('#abmm-readiness-panel').attr('tabindex', '-1');
			if ($checklist.length) {
				if ($checklist[0].scrollIntoView) $checklist[0].scrollIntoView({ block: 'start' });
				$checklist.trigger('focus');
			}
		}
		if (hash === '#abmm-verification-panel') $('#abmm-verification-panel').trigger('focus');
		if ((hash === '#placement' || hash === '#abmm-readiness-panel' || hash === '#abmm-verification-panel') && builderPanelIsNarrow()) {
			openBuilderPanel($('[data-abmm-workflow="' + state.builderSection + '"]')[0]);
		}
	}

	function populateFormFromMenu() {
		var m = getMenu();
		var s = m.settings || {};
		$('#abmm-menu-title').val(m.title || '');
		$('#abmm-cta-show').prop('checked', !!(m.cta && m.cta.show));
		$('#abmm-cta-label').val((m.cta && m.cta.label) || '');
		$('#abmm-cta-url').val((m.cta && m.cta.url) || '');
		$('#abmm-cta-target').prop('checked', !!(m.cta && m.cta.target === '_blank'));
		$('#abmm-cta-rel').val((m.cta && m.cta.rel) || '');
		$('#abmm-cta-class').val((m.cta && m.cta.class) || '');
		var brand = m.brand || {};
		$('#abmm-brand-show').prop('checked', !!brand.show);
		$('#abmm-brand-title').val(brand.title || '');
		$('#abmm-brand-url').val(brand.url || '');
		$('#abmm-brand-logo-url').val(brand.logo_url || '');
		$('#abmm-brand-logo-dark-url').val(brand.logo_dark_url || '');
		$('#abmm-brand-alt').val(brand.alt || '');
		$('#abmm-brand-logo-height').val(brand.logo_height || 40);
		var values = {
			'#abmm-preset': s.preset, '#abmm-presentation': s.presentation || 'stacked', '#abmm-layout': s.layout, '#abmm-nav-align': s.nav_align,
			'#abmm-grid-cols': s.grid_columns, '#abmm-icon-size': s.icon_size, '#abmm-icon-radius': s.icon_radius,
			'#abmm-panel-width': s.panel_width, '#abmm-sidebar-width': s.sidebar_width,
			'#abmm-header-z-index': s.header_z_index,
			'#abmm-border-radius': s.border_radius, '#abmm-shadow': s.shadow,
			'#abmm-cta-style': s.cta_style, '#abmm-panel-title-align': s.panel_title_align,
		};
		Object.keys(values).forEach(function (selector) { if (values[selector] != null) $(selector).val(values[selector]); });
		var checks = {
			'#abmm-mobile-enhancements': s.mobile_enhancements,
			'#abmm-icon-inherit-text': s.icon_inherit_text, '#abmm-full-width': s.full_width,
			'#abmm-header-transparent': s.header_transparent,
			'#abmm-uppercase-cats': s.uppercase_cats, '#abmm-show-cat-desc': s.show_cat_desc,
		};
		Object.keys(checks).forEach(function (selector) { $(selector).prop('checked', !!checks[selector]); });
		var colors = {
			'#abmm-sidebar-bg': s.sidebar_bg, '#abmm-active-bg': s.active_bg, '#abmm-panel-bg': s.panel_bg,
			'#abmm-header-bg': s.header_bg, '#abmm-accent': s.accent, '#abmm-text-color': s.text_color,
			'#abmm-nav-link-color': s.nav_link_color, '#abmm-nav-hover-color': s.nav_hover_color,
			'#abmm-muted-color': s.muted_color, '#abmm-border-color': s.border_color, '#abmm-cta-text': s.cta_text,
			'#abmm-icon-color': s.icon_color, '#abmm-icon-hover-color': s.icon_hover_color,
			'#abmm-icon-active-color': s.icon_active_color, '#abmm-icon-background': s.icon_background,
			'#abmm-icon-border-color': s.icon_border_color,
		};
		// Restoring saved colours (undo, redo, a draft) is not a user edit:
		// keep the preset the menu had instead of switching it to Custom.
		state.applyingPreset = true;
		setTimeout(function () { state.applyingPreset = false; }, 0);
		Object.keys(colors).forEach(function (selector) { setColorInput(selector, colors[selector] || ''); });
		$('.abmm-preset-card').removeClass('is-active');
		$('.abmm-preset-card[data-preset="' + (s.preset || 'custom') + '"]').addClass('is-active');
		state.family = readFamily(s);
		applyFamilyToForm();
		syncFullWidthField();
		syncIconInheritField();
		syncOptionalFeatureFields();
		populateStyleForm(s.style);
		var $renderMode = $('#abmm-render-mode');
		if ($renderMode.length) {
			$renderMode.val(s.render_mode === 'emm-classic' ? 'emm-classic' : '');
			$renderMode.data('abmmLook', $renderMode.val());
			$('.abmm-classic-notice').prop('hidden', $renderMode.val() !== 'emm-classic');
		}
		$('#abmm-classic-toggle-label').val(s.classic_toggle_label || '');
	}

	function syncSettingsFromForm() {
		var m = getMenu();
		var headerZIndex = parseInt($('#abmm-header-z-index').val(), 10);
		var previous = m.settings || {};
		// Classic (Easy Mega Menu) rendering has no form fields except the look picker.
		var $renderMode = $('#abmm-render-mode');
		var renderMode = $renderMode.length ? String($renderMode.val() || '') : String(previous.render_mode || '');
		m.title = $('#abmm-menu-title').val();
		m.cta = {
			show: $('#abmm-cta-show').is(':checked'),
			label: $('#abmm-cta-label').val(),
			url: $('#abmm-cta-url').val(),
			target: $('#abmm-cta-target').is(':checked') ? '_blank' : '',
			rel: $('#abmm-cta-rel').val() || '',
			class: $('#abmm-cta-class').val() || '',
		};
		var previousBrand = m.brand || {};
		m.brand = {
			show: $('#abmm-brand-show').is(':checked'),
			title: $('#abmm-brand-title').val() || '',
			url: $('#abmm-brand-url').val() || '',
			logo_url: $('#abmm-brand-logo-url').val() || '',
			logo_dark_url: $('#abmm-brand-logo-dark-url').val() || '',
			alt: $('#abmm-brand-alt').val() || '',
			logo_height: parseInt($('#abmm-brand-logo-height').val(), 10) || 40,
			// No controls for these: keep imported values so a save changes nothing.
			target: previousBrand.target || '',
			rel: previousBrand.rel || '',
			class: previousBrand.class || '',
		};
		// Product profiles live in their own screen so a shared menu never needs
		// copied product fields. Preserve legacy static context data on older
		// menus until an editor deliberately replaces it with a profile.
		m.context = m.context || {};
		m.settings = {
			mobile_enhancements: $('#abmm-mobile-enhancements').is(':checked'),
			preset: $('#abmm-preset').val() || 'custom',
			// Preserve imported metadata; published headers and this preview are stacked.
			presentation: (m.settings && m.settings.presentation) || 'stacked',
			layout: $('#abmm-layout').val() || 'sidebar-left',
			sidebar_bg: $('#abmm-sidebar-bg').val(),
			active_bg: $('#abmm-active-bg').val(),
			panel_bg: $('#abmm-panel-bg').val(),
			header_bg: $('#abmm-header-bg').val(),
			header_transparent: $('#abmm-header-transparent').is(':checked'),
			header_z_index: isNaN(headerZIndex) ? 1000 : headerZIndex,
			accent: $('#abmm-accent').val(),
			text_color: $('#abmm-text-color').val(),
			nav_link_color: $('#abmm-nav-link-color').val(),
			nav_hover_color: $('#abmm-nav-hover-color').val(),
			muted_color: $('#abmm-muted-color').val(),
			border_color: $('#abmm-border-color').val(),
			cta_text: $('#abmm-cta-text').val(),
			icon_inherit_text: $('#abmm-icon-inherit-text').is(':checked'),
			icon_color: $('#abmm-icon-color').val(),
			icon_hover_color: $('#abmm-icon-hover-color').val(),
			icon_active_color: $('#abmm-icon-active-color').val(),
			icon_size: parseInt($('#abmm-icon-size').val(), 10) || 22,
			icon_background: $('#abmm-icon-background').val(),
			icon_border_color: $('#abmm-icon-border-color').val(),
			icon_radius: parseInt($('#abmm-icon-radius').val(), 10) || 0,
			grid_columns: parseInt($('#abmm-grid-cols').val(), 10) || 3,
			panel_width: parseInt($('#abmm-panel-width').val(), 10) || 1000,
			full_width: $('#abmm-full-width').is(':checked'),
			sidebar_width: parseInt($('#abmm-sidebar-width').val(), 10) || 280,
			border_radius: parseInt($('#abmm-border-radius').val(), 10) || 0,
			shadow: $('#abmm-shadow').val() || 'medium',
			nav_align: $('#abmm-nav-align').val() || 'center',
			cta_style: $('#abmm-cta-style').val() || 'rounded',
			uppercase_cats: $('#abmm-uppercase-cats').is(':checked'),
			show_cat_desc: $('#abmm-show-cat-desc').is(':checked'),
			panel_title_align: $('#abmm-panel-title-align').val() || 'center',
		};
		var fam = state.family || readFamily(previous);
		// A menu saved before family looks, still on its older style, saves exactly as it was.
		var hadFamilyKeys = ['look', 'theme', 'look_accent', 'look_colors'].some(function (key) { return typeof previous[key] !== 'undefined'; });
		if (hadFamilyKeys || fam.look || fam.accent || Object.keys(fam.colors).length || fam.theme !== 'light') {
			m.settings.look = fam.look;
			m.settings.theme = fam.theme;
			m.settings.look_accent = fam.accent;
			m.settings.look_colors = $.extend({}, fam.colors);
			m.settings.corners = fam.corners || '';
			m.settings.look_shadow = fam.shadow || '';
		}
		if (fam.look && renderMode !== 'emm-classic') {
			// The fields show the look; the older style stays exactly as stored.
			['preset'].concat(Object.keys(LOOK_OWNED_FIELDS), Object.keys(LOOK_COLOR_FIELDS)).forEach(function (key) {
				if (typeof previous[key] !== 'undefined') m.settings[key] = previous[key];
			});
		}
		var style = $('[data-abmm-style-key]').length ? readStyleForm() : normalizeStyle(previous.style);
		if (Object.keys(style).length) m.settings.style = style;
		if (renderMode === 'emm-classic') {
			m.settings.render_mode = renderMode;
		} else if ($renderMode.length || previous.classic_origin) {
			// The Site look control can switch this menu back, so keep its Classic options.
			m.settings.classic_origin = true;
		}
		if (m.settings.render_mode || m.settings.classic_origin) {
			if (previous.classic_edge_bleed) m.settings.classic_edge_bleed = previous.classic_edge_bleed;
			// No controls for these: a stored value stays as it is.
			if (previous.classic_phone_scroll_fix) m.settings.classic_phone_scroll_fix = true;
			if (previous.classic_bar_padding) m.settings.classic_bar_padding = previous.classic_bar_padding;
			if (previous.classic_plain_markup) m.settings.classic_plain_markup = true;
			var $toggleLabel = $('#abmm-classic-toggle-label');
			var toggleLabel = String($toggleLabel.length ? $toggleLabel.val() : (previous.classic_toggle_label || '')).trim();
			if (toggleLabel) m.settings.classic_toggle_label = toggleLabel;
		}
	}

	function syncFullWidthField() {
		var on = $('#abmm-full-width').is(':checked');
		$('#abmm-panel-width').prop('disabled', on);
		$('#abmm-panel-width-field').toggleClass('is-disabled', on);
	}

	function syncIconInheritField() {
		var inherit = $('#abmm-icon-inherit-text').is(':checked');
		$('#abmm-icon-color').prop('disabled', inherit);
		$('#abmm-icon-color-field').toggleClass('is-disabled', inherit);
	}

	function syncOptionalFeatureFields() {
		[
			{ toggle: '#abmm-brand-show', panel: '#abmm-brand-show', label: __('Logo', 'ashbi-mega-menu') },
			{ toggle: '#abmm-cta-show', panel: '#abmm-cta-show', label: __('Button', 'ashbi-mega-menu') },
		].forEach(function (entry) {
			var $toggle = $(entry.toggle);
			var $panel = $toggle.closest('.abmm-builder-panel');
			if (!$toggle.length || !$panel.length) return;
			var enabled = $toggle.is(':checked');
			$panel.toggleClass('is-feature-disabled', !enabled);
			$panel.attr('data-feature-state', enabled ? 'enabled' : 'disabled');
			$panel.find('input, select, textarea, .abmm-pick-url').not(entry.toggle)
				.prop('disabled', !enabled);
			$panel.find('.abmm-optional-fields').prop('hidden', !enabled);
			$panel.find('.abmm-link-options').prop('hidden', !enabled);
			$panel.find('.description').first().attr('aria-live', 'polite');
		});
	}

	function setColorInput(id, value) {
		var $input = $(id);
		$input.val(value);
		if ($input.hasClass('wp-color-picker') || $input.next('.wp-picker-container').length) {
			$input.wpColorPicker('color', value);
		}
	}

	/* ---- Family looks (Design tab) -------------------------------------
	 * A menu's look is '' (an older style, from its preset and colour fields)
	 * or one of the family looks from the shared kit list (abmmAdmin.looks). While a look is on, the colour fields
	 * show the look's colours and write only to look_colors; the older
	 * preset, accent, colours, corner radius and shadow stay as stored, so
	 * picking an older style again brings the menu back exactly.
	 * ------------------------------------------------------------------- */
	var FAMILY_LOOKS = ((window.abmmAdmin && window.abmmAdmin.looks) || []).map(function (row) { return String(row[0]); });
	var FAMILY_CORNERS = ((window.abmmAdmin && window.abmmAdmin.corners) || []).map(function (row) { return String(row[0]); });
	var FAMILY_SHADOWS = ((window.abmmAdmin && window.abmmAdmin.shadows) || []).map(function (row) { return String(row[0]); });
	var FAMILY_THEMES = ['light', 'dark', 'auto'];
	var FAMILY_ACCENT = '#2457ff';
	var LOOK_COLOR_FIELDS = {
		sidebar_bg: '#abmm-sidebar-bg', active_bg: '#abmm-active-bg', panel_bg: '#abmm-panel-bg', header_bg: '#abmm-header-bg',
		text_color: '#abmm-text-color', nav_link_color: '#abmm-nav-link-color', nav_hover_color: '#abmm-nav-hover-color',
		muted_color: '#abmm-muted-color', border_color: '#abmm-border-color', cta_text: '#abmm-cta-text',
		icon_color: '#abmm-icon-color', icon_hover_color: '#abmm-icon-hover-color', icon_active_color: '#abmm-icon-active-color',
		icon_background: '#abmm-icon-background', icon_border_color: '#abmm-icon-border-color',
	};
	var LOOK_OWNED_FIELDS = { accent: '#abmm-accent', border_radius: '#abmm-border-radius', shadow: '#abmm-shadow' };
	// What the colour fields show on a look, matching assets/css/looks.css. '' means
	// "follows the page"; 'accent', 'ink' and 'accent-dark' come from the accent.
	var LOOK_PALETTES = {
		light: {
			header_bg: '', nav_link_color: '', nav_hover_color: 'accent', panel_bg: '#ffffff', sidebar_bg: '#f5f6fa',
			active_bg: '#f0f3ff', text_color: '#1d2330', muted_color: '#5d6678', border_color: '#e3e6ee', cta_text: 'ink',
			icon_color: '', icon_hover_color: 'accent', icon_active_color: 'accent', icon_background: '', icon_border_color: '',
		},
		dark: {
			header_bg: '#111114', nav_link_color: '#e8e8ed', nav_hover_color: 'accent-dark', panel_bg: '#16161a', sidebar_bg: '#1e1e24',
			active_bg: '#2a2a32', text_color: '#f2f2f5', muted_color: '#a0a0ab', border_color: '#2e2e36', cta_text: 'ink',
			icon_color: '', icon_hover_color: 'accent-dark', icon_active_color: 'accent-dark', icon_background: '', icon_border_color: '',
		},
	};
	window.ABMMLookPalettes = LOOK_PALETTES;
	// Corner radius per look and per Corners choice, matching assets/css/looks.css.
	var LOOK_RADIUS = { minimal: 12, editorial: 0, bold: 18, glass: 18, glow: 16, brutal: 0, aura: 24 };
	var CORNERS_RADIUS = { sharp: 0, soft: 8, round: 24 };
	/** The radius the site shows: on a look, Corners or the look's own; otherwise the older field. */
	function previewRadius(s) {
		if (familyLookOn()) {
			var fam = family();
			if (Object.prototype.hasOwnProperty.call(CORNERS_RADIUS, fam.corners)) return CORNERS_RADIUS[fam.corners];
			if (Object.prototype.hasOwnProperty.call(LOOK_RADIUS, fam.look)) return LOOK_RADIUS[fam.look];
		}
		return previewNumberValue(s.border_radius != null ? s.border_radius : 8, 8, 0, 24);
	}

	/** The panel shadow the site shows, matching assets/css/looks.css, or '' for the look's own. */
	function previewShadow() {
		if (!familyLookOn()) return '';
		var dark = family().theme === 'dark';
		return {
			none: '0 0 #0000',
			soft: dark ? '0 8px 24px rgb(0 0 0 / 0.45)' : '0 1px 2px rgb(0 0 0 / 0.06), 0 8px 24px rgb(0 0 0 / 0.1)',
			hard: '4px 4px 0 var(--abmm-text)',
		}[family().shadow] || '';
	}

	function readFamily(settings) {
		var s = settings || {};
		var colors = {};
		if (s.look_colors && typeof s.look_colors === 'object') {
			Object.keys(LOOK_COLOR_FIELDS).forEach(function (key) {
				if (typeof s.look_colors[key] === 'string' && s.look_colors[key]) colors[key] = s.look_colors[key];
			});
		}
		return {
			// '' is an older style; a look this version doesn't know is shown as Minimal, as on the site.
			look: FAMILY_LOOKS.indexOf(s.look) !== -1 ? s.look : (typeof s.look === 'string' && s.look && FAMILY_LOOKS.indexOf('minimal') !== -1 ? 'minimal' : ''),
			theme: FAMILY_THEMES.indexOf(s.theme) !== -1 ? s.theme : 'light',
			corners: s.corners && FAMILY_CORNERS.indexOf(s.corners) !== -1 ? s.corners : '',
			shadow: s.look_shadow && FAMILY_SHADOWS.indexOf(s.look_shadow) !== -1 ? s.look_shadow : '',
			accent: typeof s.look_accent === 'string' ? s.look_accent : '',
			colors: colors,
		};
	}

	function family() {
		if (!state.family) state.family = readFamily(getMenu().settings);
		return state.family;
	}

	function classicModeOn() {
		var $renderMode = $('#abmm-render-mode');
		if ($renderMode.length) return String($renderMode.val() || '') === 'emm-classic';
		return (getMenu().settings || {}).render_mode === 'emm-classic';
	}

	function familyLookOn() {
		return !!family().look && !classicModeOn();
	}

	function hexChannels(value) {
		var hex = String(value || '').trim().replace(/^#/, '');
		if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/./g, '$&$&');
		if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
		return [0, 2, 4].map(function (start) { return parseInt(hex.slice(start, start + 2), 16); });
	}

	function lookAccent() {
		return hexChannels(family().accent) ? family().accent : FAMILY_ACCENT;
	}

	// Black or white, whichever reads better on the accent (as the site does).
	function accentInk(accent) {
		var luminance = colorLuminance(accent);
		if (luminance === null) return '#ffffff';
		return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff';
	}

	// The dark theme lifts the accent: 62% accent, 38% white.
	function accentOnDark(accent) {
		var channels = hexChannels(accent);
		if (!channels) return accent;
		return '#' + channels.map(function (c) { return ('0' + Math.round(c * 0.62 + 255 * 0.38).toString(16)).slice(-2); }).join('');
	}

	function lookColorValue(key) {
		var fam = family();
		var palette = LOOK_PALETTES[fam.theme === 'dark' ? 'dark' : 'light'];
		var value = palette[key] || '';
		if (fam.look === 'bold' && key === 'header_bg') value = 'accent';
		if (fam.look === 'bold' && key === 'nav_link_color') value = 'ink';
		if (value === 'accent') return lookAccent();
		if (value === 'ink') return accentInk(lookAccent());
		if (value === 'accent-dark') return accentOnDark(lookAccent());
		return value;
	}

	function lookColorKey(id) {
		var found = '';
		Object.keys(LOOK_COLOR_FIELDS).forEach(function (key) {
			if (LOOK_COLOR_FIELDS[key] === '#' + id) found = key;
		});
		return found;
	}

	// Values set here are not user edits, so pickers must not mark the preset Custom.
	function quietly(fn) {
		state.applyingPreset = true;
		fn();
		setTimeout(function () { state.applyingPreset = false; }, 0);
	}

	/** Show the family-look controls, and the colour fields, for the current state. */
	function applyFamilyToForm() {
		var fam = family();
		var classic = classicModeOn();
		var on = !!fam.look && !classic;
		$('.abmm-looks-controls').prop('hidden', classic);
		$('.abmm-looks-classic-notice').prop('hidden', !classic);
		$('#abmm-look').val(fam.look);
		$('.abmm-look-card').each(function () {
			$(this).attr('aria-pressed', String($(this).data('look')) === fam.look ? 'true' : 'false');
		});
		$('#abmm-theme').prop('hidden', !on);
		$('.abmm-look-accent-field').prop('hidden', !on);
		$('input[name="abmm-theme"]').each(function () { this.checked = this.value === fam.theme; });
		$('#abmm-corners').prop('hidden', !on);
		$('input[name="abmm-corners"]').each(function () { this.checked = this.value === (fam.corners || ''); });
		$('#abmm-look-shadow, #abmm-match').prop('hidden', !on);
		$('input[name="abmm-look-shadow"]').each(function () { this.checked = this.value === (fam.shadow || ''); });
		$('.abmm-older-notice').prop('hidden', on || classic);
		Object.keys(LOOK_OWNED_FIELDS).forEach(function (key) {
			$(LOOK_OWNED_FIELDS[key]).closest('.abmm-field').prop('hidden', on);
		});
		$('.abmm-preset-card').removeClass('is-active');
		if (!on) $('.abmm-preset-card[data-preset="' + ($('#abmm-preset').val() || 'custom') + '"]').addClass('is-active');
		quietly(function () {
			if (on) setColorInput('#abmm-look-accent', lookAccent());
			Object.keys(LOOK_COLOR_FIELDS).forEach(function (key) {
				var changed = Object.prototype.hasOwnProperty.call(fam.colors, key);
				$('[data-abmm-reset-look-color="' + key + '"]').prop('hidden', !(on && changed));
				if (on) setColorInput(LOOK_COLOR_FIELDS[key], changed ? fam.colors[key] : lookColorValue(key));
			});
		});
	}

	/** Put the stored older-style values back in the fields a look took over. */
	function restoreOlderFields(older) {
		quietly(function () {
			Object.keys(LOOK_COLOR_FIELDS).forEach(function (key) { setColorInput(LOOK_COLOR_FIELDS[key], older[key] || ''); });
			setColorInput('#abmm-accent', older.accent || '');
		});
		if (older.border_radius != null) $('#abmm-border-radius').val(older.border_radius);
		if (older.shadow) $('#abmm-shadow').val(older.shadow);
	}

	function chooseLook(look) {
		if (classicModeOn() || FAMILY_LOOKS.indexOf(look) === -1) return;
		var fam = family();
		if (fam.look === look) return;
		// The owner's brand colour carries over the first time.
		if (!fam.accent) fam.accent = (getMenu().settings || {}).accent || FAMILY_ACCENT;
		fam.look = look;
		applyFamilyToForm();
		syncSettingsFromForm();
		renderPreview();
	}

	function recordLookColor(key, value) {
		var fam = family();
		if (value) fam.colors[key] = value;
		else delete fam.colors[key];
		$('[data-abmm-reset-look-color="' + key + '"]').prop('hidden', !value);
		if (!value) quietly(function () { setColorInput(LOOK_COLOR_FIELDS[key], lookColorValue(key)); });
		syncSettingsFromForm();
	}

	/** A colour picker changed: on a look it is a look colour, otherwise the preset becomes Custom. */
	function onColorPickerChange(input, ui) {
		if (state.applyingPreset) return;
		var key = lookColorKey(input.id);
		if (key && familyLookOn()) {
			var picked = ui && ui.color ? String(ui.color.toString()) : '';
			setTimeout(function () { recordLookColor(key, picked || String($(input).val() || '').trim()); }, 0);
		} else {
			markCustomPreset();
		}
		setTimeout(renderPreview, 50);
	}

	function bindFamilyControls() {
		$('.abmm-look-card').on('click', function () { chooseLook(String($(this).data('look'))); });
		$('input[name="abmm-theme"]').on('change', function () {
			if (!this.checked) return;
			family().theme = FAMILY_THEMES.indexOf(this.value) !== -1 ? this.value : 'light';
			applyFamilyToForm();
			syncSettingsFromForm();
			renderPreview();
		});
		$('input[name="abmm-corners"]').on('change', function () {
			if (!this.checked) return;
			family().corners = FAMILY_CORNERS.indexOf(this.value) !== -1 ? this.value : '';
			applyFamilyToForm();
			syncSettingsFromForm();
			renderPreview();
		});
		$('input[name="abmm-look-shadow"]').on('change', function () {
			if (!this.checked) return;
			family().shadow = FAMILY_SHADOWS.indexOf(this.value) !== -1 ? this.value : '';
			applyFamilyToForm();
			syncSettingsFromForm();
			renderPreview();
		});
		// Match my site: fill in what the theme gave, once. Nothing is saved until Save.
		$('#abmm-match-site').on('click', function () {
			var match = (window.abmmAdmin && window.abmmAdmin.match) || {};
			var fam = family();
			if (hexChannels(match.accent)) fam.accent = match.accent;
			if (match.corners && FAMILY_CORNERS.indexOf(match.corners) !== -1) fam.corners = match.corners;
			if (FAMILY_THEMES.indexOf(match.theme) !== -1) fam.theme = match.theme;
			// Nothing found, nothing changed: the note says so.
			if (match.accent || match.corners || match.theme) $('[data-abmm-style-key="font_family_mode"]').val('inherit');
			syncStyleFields();
			applyFamilyToForm();
			syncSettingsFromForm();
			renderPreview();
			$('#abmm-match-note').text(match.notice || '');
		});
		var accentChanged = function () {
			if (state.applyingPreset) return;
			setTimeout(function () {
				var value = String($('#abmm-look-accent').val() || '').trim();
				family().accent = hexChannels(value) ? value : FAMILY_ACCENT;
				// Colours that follow the accent follow the new one.
				applyFamilyToForm();
				syncSettingsFromForm();
				renderPreview();
			}, 0);
		};
		$('#abmm-look-accent').wpColorPicker({ change: accentChanged, clear: accentChanged }).on('change', accentChanged);
		$('[data-abmm-reset-look-color]').on('click', function (event) {
			event.preventDefault();
			var key = String($(this).attr('data-abmm-reset-look-color'));
			recordLookColor(key, '');
			renderPreview();
			$(LOOK_COLOR_FIELDS[key]).trigger('focus');
		});
		$('#abmm-render-mode').on('change', function () {
			// Classic shows the older style, so put its stored values back before anything saves.
			if (family().look && classicModeOn()) restoreOlderFields(getMenu().settings || {});
			applyFamilyToForm();
		});
	}

	function applyPreset(key, values) {
		$('#abmm-preset').val(key);
		$('.abmm-preset-card').removeClass('is-active');
		$('.abmm-preset-card[data-preset="' + key + '"]').addClass('is-active');
		if (!values) return;
		state.applyingPreset = true;
		setTimeout(function () { state.applyingPreset = false; }, 0);
		setColorInput('#abmm-sidebar-bg', values.sidebar_bg);
		setColorInput('#abmm-active-bg', values.active_bg);
		setColorInput('#abmm-panel-bg', values.panel_bg);
		setColorInput('#abmm-header-bg', values.header_bg);
		setColorInput('#abmm-accent', values.accent);
		setColorInput('#abmm-text-color', values.text_color);
		if (values.nav_link_color) setColorInput('#abmm-nav-link-color', values.nav_link_color);
		else if (values.text_color) setColorInput('#abmm-nav-link-color', values.text_color);
		if (values.nav_hover_color) setColorInput('#abmm-nav-hover-color', values.nav_hover_color);
		else if (values.accent) setColorInput('#abmm-nav-hover-color', values.accent);
		setColorInput('#abmm-muted-color', values.muted_color);
		setColorInput('#abmm-border-color', values.border_color);
		setColorInput('#abmm-cta-text', values.cta_text);
		if (values.shadow) $('#abmm-shadow').val(values.shadow);
		if (typeof values.border_radius !== 'undefined') {
			$('#abmm-border-radius').val(values.border_radius);
		}
		syncSettingsFromForm();
		renderPreview();
	}

	function markCustomPreset() {
		// Colour pickers report preset colours as changes; only user edits make a preset custom.
		if (state.applyingPreset) return;
		$('#abmm-preset').val('custom');
		$('.abmm-preset-card').removeClass('is-active');
		$('.abmm-preset-card[data-preset="custom"]').addClass('is-active');
	}

	// The Custom card shows the menu's own colours once they differ from a
	// preset, and a quiet empty swatch until then.
	function syncCustomPresetSwatch(s) {
		var $card = $('.abmm-preset-card--custom');
		if (!$card.length) return;
		var custom = s.preset === 'custom';
		// Colors a preset replaced stay one click away until the page reloads.
		var kept = custom ? s : state.customColors;
		$card.toggleClass('is-empty', !kept).prop('disabled', !kept);
		var colors = kept ? [kept.header_bg, kept.sidebar_bg, kept.accent] : [];
		$card.find('.abmm-preset-card__swatches span:not(.abmm-preset-card__empty)').each(function (index) {
			this.style.background = kept ? previewColorValue(colors[index], '') : '';
		});
	}

	function currentPresetValues() {
		var s = getMenu().settings || {};
		var values = {};
		['sidebar_bg', 'active_bg', 'panel_bg', 'header_bg', 'accent', 'text_color', 'nav_link_color', 'nav_hover_color', 'muted_color', 'border_color', 'cta_text', 'shadow', 'border_radius'].forEach(function (key) {
			values[key] = s[key];
		});
		return values;
	}

	// WCAG relative luminance of a #rgb or #rrggbb color; null for anything else.
	function colorLuminance(value) {
		var hex = String(value || '').trim().replace(/^#/, '');
		if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/./g, '$&$&');
		if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
		var channels = [0, 2, 4].map(function (start) {
			var c = parseInt(hex.substr(start, 2), 16) / 255;
			return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
		});
		return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
	}

	function contrastRatio(a, b) {
		var la = colorLuminance(a);
		var lb = colorLuminance(b);
		if (la === null || lb === null) return null;
		return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
	}

	// A hint, not a checklist item: colors are the owner's call, and CSS can differ on the site.
	function renderDesignWarnings() {
		var s = getMenu().settings || {};
		if (familyLookOn()) {
			// On a look the site shows the look's colours (and any the owner changed), not the older ones.
			var fam = family();
			var shown = { accent: lookAccent(), header_transparent: s.header_transparent };
			Object.keys(LOOK_COLOR_FIELDS).forEach(function (key) {
				shown[key] = Object.prototype.hasOwnProperty.call(fam.colors, key) ? fam.colors[key] : lookColorValue(key);
			});
			s = shown;
		}
		var pairs = [
			[__('Button text on the button', 'ashbi-mega-menu'), s.cta_text, s.accent],
			[__('Panel text on the panel', 'ashbi-mega-menu'), s.text_color, s.panel_bg],
			[__('Descriptions on the panel', 'ashbi-mega-menu'), s.muted_color, s.panel_bg],
			[__('Descriptions on the category bar', 'ashbi-mega-menu'), s.muted_color, s.sidebar_bg],
			[__('Category text on the category bar', 'ashbi-mega-menu'), s.text_color, s.sidebar_bg],
			[__('Active category text', 'ashbi-mega-menu'), s.text_color, s.active_bg],
		];
		if (!s.header_transparent) pairs.push([__('Menu links on the header', 'ashbi-mega-menu'), s.nav_link_color, s.header_bg]);
		var $warning = $('#abmm-contrast-warning');
		var $list = $warning.find('ul').empty();
		pairs.forEach(function (pair) {
			var ratio = contrastRatio(pair[1], pair[2]);
			if (ratio !== null && ratio < 4.5) {
				/* translators: 1: what is being checked, 2: its contrast ratio, such as 3.2. */
				$('<li />').text(sprintf(__('%1$s: contrast %2$s:1, aim for at least 4.5:1', 'ashbi-mega-menu'), pair[0], ratio.toFixed(1))).appendTo($list);
			}
		});
		$warning.prop('hidden', !$list.children().length);
		var brand = getMenu().brand || {};
		$('#abmm-logo-alt-warning').prop('hidden', !(brand.show && String(brand.logo_url || brand.logo_dark_url || '').trim() && !String(brand.alt || '').trim() && !String(brand.title || '').trim()));
		var classicLook = String(s.render_mode || '') === 'emm-classic';
		var classicFrame = classicLook && !deviceFrame.failed && devicePreviewAvailable();
		$('.abmm-classic-preview-note').prop('hidden', !classicFrame);
		$('.abmm-classic-preview-fallback').prop('hidden', !classicLook || classicFrame);
		if (window.ABMMAdvanced) window.ABMMAdvanced.refresh(getMenu());
	}

	function previewColorValue(value, fallback) {
		var candidate = String(value == null ? '' : value).trim();
		return /^(?:#[0-9a-f]{3}(?:[0-9a-f]{3})?|transparent)$/i.test(candidate) ? candidate : fallback;
	}

	function previewNumberValue(value, fallback, min, max) {
		var candidate = parseInt(value, 10);
		if (!isFinite(candidate)) return fallback;
		return Math.min(max, Math.max(min, candidate));
	}

	function settingsStyleAttr(s) {
		return (
			'--abmm-sidebar-bg:' +
			previewColorValue(s.sidebar_bg, '#f0f0f5') +
			';--abmm-active-bg:' +
			previewColorValue(s.active_bg, '#fff') +
			';--abmm-panel-bg:' +
			previewColorValue(s.panel_bg, '#fff') +
			';--abmm-header-bg:' +
			previewColorValue(s.header_bg, '#fff') +
			';--abmm-accent:' +
			previewColorValue(s.accent, '#1a73e8') +
			';--abmm-text:' +
			previewColorValue(s.text_color, '#2c2c2c') +
			';--abmm-nav-link:' +
			previewColorValue(s.nav_link_color || s.text_color, '#2c2c2c') +
			';--abmm-nav-hover:' +
			previewColorValue(s.nav_hover_color || s.accent, '#1a73e8') +
			';--abmm-muted:' +
			previewColorValue(s.muted_color, '#6b6b6b') +
			';--abmm-border:' +
			previewColorValue(s.border_color, '#e5e5ea') +
			';--abmm-cta-text:' +
			previewColorValue(s.cta_text, '#fff') +
			';--abmm-icon-default:' +
			(s.icon_inherit_text ? 'currentColor' : previewColorValue(s.icon_color || s.text_color, '#2c2c2c')) +
			';--abmm-icon-default-hover:' +
			previewColorValue(s.icon_hover_color || s.accent, '#1a73e8') +
			';--abmm-icon-default-active:' +
			previewColorValue(s.icon_active_color || s.accent, '#1a73e8') +
			';--abmm-icon-default-size:' +
			previewNumberValue(s.icon_size, 22, 12, 64) +
			'px;--abmm-icon-default-background:' +
			previewColorValue(s.icon_background, 'transparent') +
			';--abmm-icon-default-border:' +
			previewColorValue(s.icon_border_color, 'transparent') +
			';--abmm-icon-default-radius:' +
			previewNumberValue(s.icon_radius, 0, 0, 24) +
			'px' +
			';--abmm-grid-cols:' +
			previewNumberValue(s.grid_columns, 3, 1, 4) +
			';--abmm-panel-width:' +
			previewNumberValue(s.panel_width, 1000, 640, 1400) +
			'px;--abmm-sidebar-width:' +
			previewNumberValue(s.sidebar_width, 280, 180, 420) +
			'px;--abmm-radius:' +
			previewRadius(s) +
			'px;--abmm-z-index:' +
			previewNumberValue(s.header_z_index != null ? s.header_z_index : 1000, 1000, 0, 99999) +
			';'
		);
	}

	/* ---------------------------------------------------------------------
	 * Fonts and dropdown height (settings.style). Mirrors ABMM_Style in PHP:
	 * only values that are set are kept, so untouched menus stay unchanged.
	 * ------------------------------------------------------------------- */
	var STYLE_GROUPS = {
		top: ['nav__list > .abmm-nav__item > .abmm-nav__link'],
		cat: ['mega__cat-title', 'mega__section-title'],
		desc: ['mega__cat-desc', 'mega__col-description', 'mega__grid-description'],
		link: ['mega__col-label', 'mega__grid-label'],
	};
	var STYLE_WEIGHTS = ['100', '200', '300', '400', '500', '600', '700', '800', '900'];
	var STYLE_TRANSFORMS = ['none', 'uppercase', 'lowercase', 'capitalize'];

	var GENERIC_FAMILIES = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong'];

	/** Same as ABMM_Style::sanitize_font_family(): every name quoted, so a stray quote can't break the CSS. */
	function cleanFontFamily(value) {
		return String(value || '').slice(0, 200).split(',').map(function (name) {
			name = name.replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim();
			if (!name) return '';
			return GENERIC_FAMILIES.indexOf(name.toLowerCase()) !== -1 ? name.toLowerCase() : '"' + name + '"';
		}).filter(Boolean).join(', ');
	}

	/** The kit's system fonts for Serif, Grotesk or Mono, or ''. */
	function systemFontStack(mode) {
		var stacks = (window.abmmAdmin && window.abmmAdmin.fontStacks) || {};
		return Object.prototype.hasOwnProperty.call(stacks, mode) ? String(stacks[mode]) : '';
	}

	function normalizeStyle(raw) {
		raw = raw || {};
		var get = function (key) { return raw[key] == null ? '' : String(raw[key]).trim(); };
		var out = {};
		var mode = get('panel_height_mode');
		if (['auto', 'fixed', 'max'].indexOf(mode) !== -1) {
			out.panel_height_mode = mode;
			if (mode !== 'auto') {
				var height = Math.abs(parseInt(get('panel_height'), 10)) || 0;
				out.panel_height = height ? Math.min(1200, Math.max(200, height)) : 520;
			}
		}
		var fontMode = get('font_family_mode');
		if (fontMode === 'inherit' || systemFontStack(fontMode)) out.font_family_mode = fontMode;
		else if (fontMode === 'custom' && cleanFontFamily(get('font_family'))) {
			out.font_family_mode = 'custom';
			out.font_family = cleanFontFamily(get('font_family'));
		}
		Object.keys(STYLE_GROUPS).forEach(function (group) {
			var size = Math.abs(parseInt(get(group + '_font_size'), 10)) || 0;
			if (size) out[group + '_font_size'] = Math.min(40, Math.max(10, size));
			if (STYLE_WEIGHTS.indexOf(get(group + '_font_weight')) !== -1) out[group + '_font_weight'] = get(group + '_font_weight');
		});
		var spacing = get('top_letter_spacing');
		if (spacing !== '' && isFinite(Number(spacing))) out.top_letter_spacing = String(Math.round(Math.min(10, Math.max(-2, Number(spacing))) * 10) / 10);
		if (STYLE_TRANSFORMS.indexOf(get('top_text_transform')) !== -1) out.top_text_transform = get('top_text_transform');
		return out;
	}

	/** Same CSS as ABMM_Style::css() for an Ashbi header, scoped to the editor preview. */
	function styleCss(style, scope, media) {
		style = style || {};
		var rules = [];
		var desk = [];
		var deskScope = scope + ':not(.abmm-force-mobile)';
		if (style.font_family_mode === 'inherit') rules.push(scope + ',' + scope + ' *{font-family:inherit}');
		else if (style.font_family_mode === 'custom' && style.font_family) rules.push(scope + ',' + scope + ' *{font-family:' + cleanFontFamily(style.font_family) + '}');
		else if (systemFontStack(style.font_family_mode)) rules.push(scope + ',' + scope + ' *{font-family:' + systemFontStack(style.font_family_mode) + '}');
		Object.keys(STYLE_GROUPS).forEach(function (group) {
			var d = [];
			if (style[group + '_font_size']) d.push('font-size:' + parseInt(style[group + '_font_size'], 10) + 'px');
			if (STYLE_WEIGHTS.indexOf(String(style[group + '_font_weight'] || '')) !== -1) d.push('font-weight:' + style[group + '_font_weight']);
			if (group === 'top' && style.top_letter_spacing != null && isFinite(Number(style.top_letter_spacing))) d.push('letter-spacing:' + Number(style.top_letter_spacing) + 'px');
			if (group === 'top' && STYLE_TRANSFORMS.indexOf(style.top_text_transform) !== -1) d.push('text-transform:' + style.top_text_transform);
			if (d.length) desk.push(STYLE_GROUPS[group].map(function (target) { return deskScope + ' .abmm-' + target; }).join(',') + '{' + d.join(';') + '}');
		});
		var panel = deskScope + ' .abmm-mega__panel';
		if (style.panel_height_mode === 'auto') desk.push(panel + '{max-height:none}');
		else if (style.panel_height_mode === 'fixed') desk.push(panel + '{height:' + parseInt(style.panel_height, 10) + 'px;max-height:' + parseInt(style.panel_height, 10) + 'px;overflow-y:auto}');
		else if (style.panel_height_mode === 'max') desk.push(panel + '{max-height:' + parseInt(style.panel_height, 10) + 'px;overflow-y:auto}');
		if (desk.length) rules.push(media === false ? desk.join('') : '@media (min-width:901px){' + desk.join('') + '}');
		return rules.join('');
	}

	function readStyleForm() {
		var raw = {};
		$('[data-abmm-style-key]').each(function () { raw[$(this).attr('data-abmm-style-key')] = $(this).val(); });
		return normalizeStyle(raw);
	}

	function populateStyleForm(style) {
		style = style || {};
		$('[data-abmm-style-key]').each(function () {
			var key = $(this).attr('data-abmm-style-key');
			$(this).val(style[key] != null ? style[key] : (key === 'panel_height' ? 520 : ''));
		});
		syncStyleFields();
	}

	/** Show fields such as "Custom font names" only when they apply. */
	function syncStyleFields() {
		$('[data-abmm-style-when]').each(function () {
			var rule = String($(this).attr('data-abmm-style-when')).split('=');
			var current = String($('[data-abmm-style-key="' + rule[0] + '"]').val() || '');
			$(this).prop('hidden', rule[1].split(',').indexOf(current) === -1);
		});
	}

	function settingsClassList(s) {
		var classes = [
			'abmm-header',
			'abmm-preview-frame',
			'abmm-layout--' + (s.layout || 'sidebar-left'),
			'abmm-shadow--' + (s.shadow || 'medium'),
			'abmm-nav-align--' + (s.nav_align || 'center'),
			'abmm-cta--' + (s.cta_style || 'rounded'),
			'abmm-title--' + (s.panel_title_align || 'center'),
		];
		if (s.uppercase_cats) classes.push('abmm-cats-upper');
		if (s.mobile_enhancements) classes.push('abmm-mobile-enhanced');
		if (!s.show_cat_desc) classes.push('abmm-hide-cat-desc');
		if (s.full_width) classes.push('abmm-full-width');
		if (s.header_transparent) classes.push('abmm-header--transparent');
		return classes.join(' ');
	}

	function setStatus(msg, isError) {
		var $el = $('.abmm-save-status');
		if (!$el.length) return;
		clearTimeout(state.statusTimer);
		$el.text(msg).toggleClass('is-error', !!isError).addClass('is-visible');
		if (msg) {
			state.statusTimer = setTimeout(function () {
				renderSaveState();
			}, 3000);
		}
	}

	function setUndoStatus(msg, onUndo) {
		var $el = $('.abmm-save-status');
		clearTimeout(state.statusTimer);
		$el.empty().removeClass('is-error').addClass('is-visible');
		$('<span class="abmm-save-status__message" />').text(msg).appendTo($el);
		$('<button type="button" class="button-link abmm-status-undo" />').text(__('Undo', 'ashbi-mega-menu')).on('click', function () {
			clearTimeout(state.statusTimer); onUndo(); markDirtyState();
		}).appendTo($el);
		// No timer: it stays until the next edit replaces it, however long that takes.
	}

	// A removed row takes keyboard focus with it, so hand focus to its neighbour.
	function focusAfterRemove($rows, index, selector, $fallback) {
		var usable = function () { return !$(this).closest('[hidden]').length; };
		var $row = $rows.eq(Math.min(index, $rows.length - 1));
		var $target = $rows.length ? $row.find(selector).filter(usable).first() : $();
		if (!$target.length && $rows.length) $target = $row.find('.abmm-row-menu__toggle').filter(usable).first();
		if (!$target.length && $rows.length) $target = $row.find('button').filter(usable).first();
		($target.length ? $target : $fallback).trigger('focus');
	}

	function responseMessage(response, fallback) {
		if (response && response.data && response.data.message) return response.data.message;
		return fallback;
	}

	function requestErrorMessage(xhr, fallback) {
		if (xhr && xhr.responseJSON) {
			return responseMessage(xhr.responseJSON, fallback);
		}
		return fallback;
	}

	function setListStatus(msg, isError, shouldFocus) {
		var $el = $('#abmm-list-status');
		if (!$el.length) return;
		$el.empty()
			.text(msg)
			.toggleClass('is-error', !!isError)
			.toggleClass('is-visible', !!msg)
			.attr('role', isError ? 'alert' : 'status');
		if (shouldFocus && msg) $el.trigger('focus');
	}

	function showClipboardFallback($button, shortcode) {
		var $fallback = $('<input type="text" class="abmm-copy-fallback" readonly />').val(shortcode).attr('aria-label', S.copyError);
		$button.closest('.abmm-menu-card__shortcode, .abmm-placement-panel').find('.abmm-copy-fallback').remove();
		$button.after($fallback);
		$fallback.trigger('focus').select();
		if (state.menuId) setStatus(S.copyError, true);
		else setListStatus(S.copyError, true, false);
	}

	function setImportStatus(msg, isError) {
		var $el = $('#abmm-import-status');
		clearTimeout(state.importStatusTimer);
		$el.text(msg).toggleClass('is-error', !!isError).addClass('is-visible');
		// An error stays until the next import attempt, so it can be read and acted on.
		if (msg && !isError) {
			state.importStatusTimer = setTimeout(function () {
				$el.removeClass('is-visible');
			}, 4000);
		}
	}

	function renderImportPreview(preview, onConfirm) {
		var $preview = $('#abmm-import-preview').empty().prop('hidden', false);
		$('<h3 />').text(S.importPreview).appendTo($preview);
		var $list = $('<ul class="abmm-import-preview__list" />').appendTo($preview);
		(preview.changes || []).forEach(function (change) {
			var labels = { create: __('Create', 'ashbi-mega-menu'), update: __('Update', 'ashbi-mega-menu'), create_copy: __('Create independent copy', 'ashbi-mega-menu') };
			$('<li />').text(/* translators: 1: import action, 2: menu title, 3: number of menu items. */ sprintf(_n('%1$s: %2$s (%3$d item)', '%1$s: %2$s (%3$d items)', Number(change.item_count) || 0, 'ashbi-mega-menu'), labels[change.action] || change.action, change.title, Number(change.item_count) || 0)).appendTo($list);
		});
		if (preview.remove_count) {
			$('<p class="description is-warning" />').text(/* translators: %d: number of menus. */ sprintf(_n('Replace mode will remove %d existing menu.', 'Replace mode will remove %d existing menus.', Number(preview.remove_count) || 0, 'ashbi-mega-menu'), Number(preview.remove_count) || 0)).appendTo($preview);
		}
		var $actions = $('<div class="abmm-import-preview__actions" />').appendTo($preview);
		$('<button type="button" class="button button-primary" />').text(S.importConfirm).on('click', onConfirm).appendTo($actions);
		$('<button type="button" class="button" />').text(S.importCancel).on('click', function () {
			$preview.empty().prop('hidden', true);
		}).appendTo($actions);
	}

	/* ---------- List page ---------- */
	function initBackupRecovery() {
		var revision = '';
		var $list = $('#abmm-backup-list');
		var $status = $('#abmm-backup-status');
		if (!$list.length) return;
		function status(message, error) {
			$status.text(message).attr('role', error ? 'alert' : 'status');
		}
		// The list loads the first time the panel opens. The button only shows to
		// try again after a failure.
		function showRetry(show) {
			$('.abmm-load-backups').prop('hidden', !show);
		}
		$('#abmm-backup-panel').one('toggle', function () {
			if (this.open) $('.abmm-load-backups').trigger('click');
		});
		$('.abmm-load-backups').on('click', function () {
			var $button = $(this).prop('disabled', true);
			status(S.backupLoading || 'Loading recovery snapshots…', false);
			$.post(abmmAdmin.ajaxUrl, { action: 'abmm_list_backups', nonce: abmmAdmin.nonce })
				.done(function (res) {
					if (!res || !res.success || !res.data) { status(responseMessage(res, S.backupLoadError || 'Snapshots could not be loaded.'), true); showRetry(true); return; }
					showRetry(false);
					revision = String(res.data.revision || '');
					$list.empty();
					(res.data.backups || []).forEach(function (backup) {
						var $row = $('<div class="abmm-backup-row" />').attr('data-backup-id', backup.id);
						$('<strong />').text((S.backupSummary || '%1$s — menus: %2$s').replace('%1$s', function () { if (backup.created_label) return backup.created_label; var when = new Date(backup.created_at); return isNaN(when.getTime()) ? String(backup.created_at) : when.toLocaleString(); }).replace('%2$s', String(backup.menu_count))).appendTo($row);
						$('<button type="button" class="button abmm-export-backup" />').text(S.backupExport || 'Export snapshot').attr('data-backup-id', backup.id).appendTo($row);
						$('<button type="button" class="button abmm-restore-backup" />').text(S.backupRestore || 'Restore snapshot').attr('data-backup-id', backup.id).appendTo($row);
						$row.appendTo($list);
					});
					status($list.children().length ? (S.backupGuidance || 'Export a snapshot before restoring. Restore replaces every current menu.') : (S.backupEmpty || 'No recovery snapshots are available yet.'), false);
				}).fail(function (xhr) { status(requestErrorMessage(xhr, S.backupLoadError || 'Snapshots could not be loaded.'), true); showRetry(true); })
				.always(function () { $button.prop('disabled', false); });
		});
		$list.on('click', '.abmm-export-backup', function () {
			var $button = $(this).prop('disabled', true);
			var id = String($button.attr('data-backup-id'));
			$.post(abmmAdmin.ajaxUrl, { action: 'abmm_export_backup', nonce: abmmAdmin.nonce, backup_id: id })
				.done(function (res) {
					if (!res || !res.success || !res.data || !res.data.menus) { status(responseMessage(res, S.backupExportError || 'Snapshot export failed.'), true); return; }
					downloadMenuJson('snapshot-' + id, JSON.stringify(res.data, null, 2));
					status(S.backupExported || 'Snapshot exported. Keep the downloaded JSON file for recovery.', false);
				}).fail(function (xhr) { status(requestErrorMessage(xhr, S.backupExportError || 'Snapshot export failed.'), true); })
				.always(function () { $button.prop('disabled', false); });
		});
		$list.on('click', '.abmm-restore-backup', function () {
			$list.find('.abmm-backup-confirm').remove();
			var $row = $(this).closest('.abmm-backup-row');
			var $confirm = $('<div class="abmm-backup-confirm" role="alert" />').appendTo($row);
			$('<p />').text(S.backupConfirmWarning || 'Replace ALL current menus with this snapshot? Current menus will be backed up first. Published placements may change. Export your current menus before continuing.').appendTo($confirm);
			$('<button type="button" class="button button-primary abmm-confirm-backup" />').text(S.backupConfirm || 'Replace menus with snapshot').appendTo($confirm).trigger('focus');
			$('<button type="button" class="button abmm-cancel-backup" />').text(S.cancel || 'Cancel').appendTo($confirm);
		});
		$list.on('click', '.abmm-cancel-backup', function () {
			var $row = $(this).closest('.abmm-backup-row');
			$row.find('.abmm-backup-confirm').remove();
			$row.find('.abmm-restore-backup').trigger('focus');
		});
		$list.on('click', '.abmm-confirm-backup', function () {
			var $row = $(this).closest('.abmm-backup-row');
			var $buttons = $list.find('button').add('.abmm-load-backups').prop('disabled', true);
			status(S.backupRestoring || 'Restoring snapshot…', false);
			$.post(abmmAdmin.ajaxUrl, { action: 'abmm_restore_backup', nonce: abmmAdmin.nonce, backup_id: $row.attr('data-backup-id'), revision: revision })
				.done(function (res) {
					if (!res || !res.success) { status(responseMessage(res, S.backupRestoreError || 'Snapshot restore failed. Reload snapshots before retrying.'), true); showRetry(true); return; }
					status(responseMessage(res, S.backupRestored || 'Snapshot restored. Reloading menus…'), false);
					setTimeout(function () { window.location.reload(); }, 700);
				}).fail(function (xhr) { status(requestErrorMessage(xhr, S.backupRestoreError || 'Snapshot restore failed. Reload snapshots before retrying.'), true); showRetry(true); })
				.always(function () { $buttons.prop('disabled', false); $row.find('.abmm-backup-confirm').remove(); });
		});
	}

	/* History: one place for each menu's saved versions and the backups of all menus. */
	var historyRequest = 0;

	function showMenuVersions(id) {
		var $host = $('#abmm-history-versions');
		var request = ++historyRequest;
		var $note = $('<p role="status" />').text(__('Loading…', 'ashbi-mega-menu'));
		var $rows = $('<ul class="abmm-version-list" />');
		$host.empty().append($note, $rows);
		$.post(abmmAdmin.ajaxUrl, { action: 'abmm_menu_versions', nonce: abmmAdmin.nonce, menu_id: id }).done(function (res) {
			if (request !== historyRequest) return;
			if (!res || !res.success || !res.data) { $note.text(responseMessage(res, __('Saved versions could not be loaded.', 'ashbi-mega-menu'))); return; }
			var versions = res.data.versions || [];
			$note.text(versions.length
				? __('Restoring replaces this menu on your site right away. The current version is kept, so you can change your mind.', 'ashbi-mega-menu')
				: __('No saved versions yet. One is kept the next time you save a change.', 'ashbi-mega-menu'));
			versions.forEach(function (version) {
				var $row = $('<li />').appendTo($rows);
				/* translators: 1: date and time, 2: number of menu items. */
				$('<span />').text(sprintf(_n('%1$s, %2$d menu item', '%1$s, %2$d menu items', Number(version.items) || 0, 'ashbi-mega-menu'), version.saved_label, Number(version.items) || 0)).appendTo($row);
				$('<button type="button" class="button button-small abmm-restore-version" />').text(__('Restore', 'ashbi-mega-menu')).on('click', function (event) {
					var $restore = $(this);
					// Restoring changes the live menu, and the second click of a double-click is not a decision.
					if (event.originalEvent && event.originalEvent.detail > 1) return;
					if (!$restore.data('confirmed')) {
						var label = $restore.text();
						$restore.data('confirmed', true).text(__('Click again to restore', 'ashbi-mega-menu'));
						setTimeout(function () {
							if ($restore.prop('disabled')) return;
							$restore.data('confirmed', false).text(label);
						}, 5000);
						return;
					}
					$restore.prop('disabled', true);
					$.post(abmmAdmin.ajaxUrl, { action: 'abmm_restore_menu_version', nonce: abmmAdmin.nonce, menu_id: id, version_id: version.id, base_revision: res.data.revision }).done(function (restored) {
						if (restored && restored.success) {
							setListStatus(responseMessage(restored, ''), false, false);
							window.location.reload();
							return;
						}
						$restore.prop('disabled', false);
						$note.text(responseMessage(restored, __('The saved version could not be restored. Nothing was changed.', 'ashbi-mega-menu')));
					}).fail(function (xhr) {
						$restore.prop('disabled', false);
						$note.text(requestErrorMessage(xhr, __('The saved version could not be restored. Nothing was changed.', 'ashbi-mega-menu')));
					});
				}).appendTo($row);
			});
		}).fail(function (xhr) {
			if (request !== historyRequest) return;
			$note.text(requestErrorMessage(xhr, __('Saved versions could not be loaded.', 'ashbi-mega-menu')));
		});
	}

	function openMenuHistory(id) {
		var $select = $('#abmm-history-menu');
		$('#abmm-backup-panel').prop('open', true);
		if (id && $select.find('option').filter(function () { return this.value === String(id); }).length) $select.val(String(id));
		if ($select.val()) showMenuVersions($select.val());
		// The card's menu returns focus to its button first, so move on after it.
		setTimeout(function () {
			var title = document.getElementById('abmm-history-title');
			if (!title) return;
			title.focus();
			if (title.scrollIntoView) title.scrollIntoView({ block: 'center' });
		}, 0);
	}

	function initMenuHistory() {
		var $select = $('#abmm-history-menu');
		$select.on('change', function () {
			if (this.value) showMenuVersions(this.value);
		});
		// Opened by hand: show the selected menu's versions, once.
		$('#abmm-backup-panel').on('toggle', function () {
			if (this.open && $select.val() && !$('#abmm-history-versions').children().length) showMenuVersions($select.val());
		});
		$('.abmm-menu-versions').on('click', function () {
			openMenuHistory($(this).data('menu-id'));
		});
		// The editor's "History" link lands here with the menu it came from.
		var fromEditor = new window.URLSearchParams(window.location.search).get('abmm_history');
		if (fromEditor) openMenuHistory(fromEditor);
	}

	// Dashboard card "⋯" menus: a menu button with a small popover of actions.
	function initCardMenus() {
		function items($menu) {
			return $menu.find('[role="menuitem"]').filter(function () { return !this.disabled; });
		}
		function closeMenu($wrap, restoreFocus) {
			var $toggle = $wrap.find('.abmm-card-menu__toggle');
			$wrap.removeClass('is-open').find('.abmm-card-menu__list').prop('hidden', true);
			$toggle.attr('aria-expanded', 'false');
			if (restoreFocus) $toggle.trigger('focus');
		}
		function openMenu($wrap, focusLast) {
			$('.abmm-card-menu.is-open').not($wrap).each(function () { closeMenu($(this), false); });
			var $menu = $wrap.addClass('is-open').find('.abmm-card-menu__list').prop('hidden', false);
			$wrap.find('.abmm-card-menu__toggle').attr('aria-expanded', 'true');
			var $items = items($menu);
			$items.eq(focusLast ? $items.length - 1 : 0).trigger('focus');
		}
		$(document).on('click', '.abmm-card-menu__toggle', function () {
			var $wrap = $(this).closest('.abmm-card-menu');
			if ($wrap.hasClass('is-open')) closeMenu($wrap, true);
			else openMenu($wrap, false);
		});
		$(document).on('keydown', '.abmm-card-menu__toggle', function (e) {
			if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
			e.preventDefault();
			openMenu($(this).closest('.abmm-card-menu'), e.key === 'ArrowUp');
		});
		$(document).on('keydown', '.abmm-card-menu__list', function (e) {
			var $wrap = $(this).closest('.abmm-card-menu');
			var $items = items($(this));
			var index = $items.index(document.activeElement);
			if (e.key === 'Escape') {
				e.preventDefault();
				closeMenu($wrap, true);
			} else if (e.key === 'Tab') {
				closeMenu($wrap, false);
			} else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
				e.preventDefault();
				var next = e.key === 'Home' ? 0 : (e.key === 'End' ? $items.length - 1 : index + (e.key === 'ArrowDown' ? 1 : -1));
				$items.eq((next + $items.length) % $items.length).trigger('focus');
			}
		});
		// Item handlers run first; then the menu closes and focus returns to its button.
		$(document).on('click', '.abmm-card-menu__list [role="menuitem"]', function () {
			closeMenu($(this).closest('.abmm-card-menu'), true);
		});
		$(document).on('click focusin', function (e) {
			$('.abmm-card-menu.is-open').each(function () {
				if (!$.contains(this, e.target)) closeMenu($(this), false);
			});
		});
	}

	/* Import from a classic WordPress menu: preview (a dry run), then import as a draft. */
	function initNavMenuImport() {
		var $panel = $('#abmm-nav-import-panel');
		if (!$panel.length) return;
		var $select = $('#abmm-nav-import-menu');
		var $result = $('#abmm-nav-import-result');
		var $confirm = $panel.find('.abmm-nav-import-confirm');
		var $hint = $('#abmm-nav-import-hint');
		var $status = $('#abmm-nav-import-status');
		var previewed = '';

		function status(message, isError) {
			$status.text(message || '').toggleClass('is-error', !!isError).attr('role', isError ? 'alert' : 'status');
		}

		function reset() {
			previewed = '';
			$result.empty().prop('hidden', true);
			$confirm.prop('disabled', true);
			$hint.text(__('Preview the menu first.', 'ashbi-mega-menu')).prop('hidden', false);
			status('');
		}

		function list(title, rows, className) {
			if (!rows.length) return;
			var $section = $('<div class="abmm-nav-import__section" />').addClass(className || '').appendTo($result);
			$('<h4 />').text(title).appendTo($section);
			var $ul = $('<ul />').appendTo($section);
			rows.forEach(function (text) { $('<li />').text(text).appendTo($ul); });
		}

		function render(data) {
			var report = data.report || {};
			$result.empty().prop('hidden', false);
			/* translators: %s: the new menu's title. */
			$('<h3 class="abmm-nav-import__title" />').text(sprintf(__('Preview: %s', 'ashbi-mega-menu'), data.title || '')).appendTo($result);
			list(__('Menu bar', 'ashbi-mega-menu'), (data.summary || []).map(function (item) {
				/* translators: %s: menu item label. */
				if (item.type !== 'mega') return sprintf(__('%s: link', 'ashbi-mega-menu'), item.label);
				var links = (item.categories || []).reduce(function (sum, cat) { return sum + (cat.links || 0); }, 0);
				if (item.columns_only) {
					/* translators: 1: menu item label, 2: number of links. */
					return sprintf(_n('%1$s: dropdown with %2$d link', '%1$s: dropdown with %2$d links', links, 'ashbi-mega-menu'), item.label, links);
				}
				/* translators: 1: menu item label, 2: number of categories, 3: number of links. */
				return sprintf(__('%1$s: dropdown with %2$d categories and %3$d links', 'ashbi-mega-menu'), item.label, (item.categories || []).length, links);
			}), 'is-outline');
			/* translators: %d: number of menu entries. */
			$('<p class="abmm-nav-import__count" />').text(sprintf(_n('%d entry will be imported.', '%d entries will be imported.', report.imported || 0, 'ashbi-mega-menu'), report.imported || 0)).appendTo($result);
			list(__('Moved up a level', 'ashbi-mega-menu'), (report.flattened || []).map(function (row) {
				/* translators: 1: menu item label, 2: its depth in the WordPress menu, 3: where it now appears. */
				return sprintf(__('%1$s (level %2$d) is now %3$s.', 'ashbi-mega-menu'), row.label, row.depth, row.into);
			}), 'is-info');
			list(__('Skipped', 'ashbi-mega-menu'), (report.skipped || []).map(function (row) {
				return row.label + ': ' + row.reason;
			}), 'is-warning');
			list(__('Check after importing', 'ashbi-mega-menu'), report.warnings || [], 'is-warning');
		}

		function request(mode) {
			return $.post(abmmAdmin.ajaxUrl, { action: 'abmm_import_nav_menu', nonce: abmmAdmin.nonce, source: String($select.val() || ''), mode: mode });
		}

		$select.on('change', reset);
		$panel.find('.abmm-nav-import-preview').on('click', function () {
			var $button = $(this).prop('disabled', true);
			var term = String($select.val() || '');
			reset();
			status(__('Reading the WordPress menu…', 'ashbi-mega-menu'));
			request('preview').done(function (res) {
				if (!res || !res.success || !res.data) { status(responseMessage(res, __('The menu could not be read.', 'ashbi-mega-menu')), true); return; }
				render(res.data);
				previewed = term;
				$confirm.prop('disabled', false);
				$hint.prop('hidden', true);
				status('');
			}).fail(function (xhr) {
				status(requestErrorMessage(xhr, __('The menu could not be read.', 'ashbi-mega-menu')), true);
			}).always(function () {
				$button.prop('disabled', false);
			});
		});
		$confirm.on('click', function () {
			if (!previewed || previewed !== String($select.val() || '')) { reset(); return; }
			$confirm.prop('disabled', true);
			status(__('Importing…', 'ashbi-mega-menu'));
			request('import').done(function (res) {
				if (!res || !res.success || !res.data || !res.data.edit_url) {
					status(responseMessage(res, __('The menu could not be imported.', 'ashbi-mega-menu')), true);
					$confirm.prop('disabled', false);
					return;
				}
				status(__('Imported as a new menu. Opening it…', 'ashbi-mega-menu'));
				// A link too, in case opening the editor is slow or blocked.
				$status.append(' ', $('<a class="abmm-nav-import__open" />').attr('href', res.data.edit_url).text(__('Open the new menu', 'ashbi-mega-menu')));
				window.location.assign(res.data.edit_url);
			}).fail(function (xhr) {
				status(requestErrorMessage(xhr, __('The menu could not be imported.', 'ashbi-mega-menu')), true);
				$confirm.prop('disabled', false);
			});
		});
	}

	// Dashboard search, sort and grid/list view. Only rendered for more than six menus.
	function initMenuToolbar() {
		var $toolbar = $('[data-abmm-menu-toolbar]');
		var $grid = $('[data-abmm-menu-cards]');
		if (!$toolbar.length || !$grid.length) return;
		var key = 'abmmMenuView:' + ($toolbar.attr('data-abmm-user') || '0');
		var $search = $toolbar.find('[data-abmm-menu-search]');
		var $sort = $toolbar.find('[data-abmm-menu-sort]');
		var $cards = $grid.children('.abmm-menu-card');
		var $empty = $('[data-abmm-menu-noresults]');
		var $results = $('[data-abmm-menu-results]');
		var $count = $('[data-abmm-menu-count]');
		var total = $cards.length;
		var timer = null;
		function read() {
			try { return JSON.parse(window.localStorage.getItem(key) || '{}') || {}; } catch (error) { return {}; }
		}
		function write(prefs) {
			try { window.localStorage.setItem(key, JSON.stringify(prefs)); } catch (error) { /* Private mode: the choice lasts for this visit. */ }
		}
		function setView(view) {
			view = view === 'list' ? 'list' : 'grid';
			$grid.toggleClass('is-list', view === 'list');
			$toolbar.find('[data-abmm-view]').each(function () {
				var on = $(this).attr('data-abmm-view') === view;
				$(this).toggleClass('is-current', on).attr('aria-pressed', on ? 'true' : 'false');
			});
		}
		function sortCards(by) {
			var sorted = $cards.get().sort(function (a, b) {
				if (by === 'name') return String($(a).attr('data-abmm-title')).localeCompare(String($(b).attr('data-abmm-title')));
				return Number($(a).attr('data-abmm-order')) - Number($(b).attr('data-abmm-order'));
			});
			$grid.append(sorted);
		}
		function filter() {
			var term = $.trim(String($search.val() || '')).toLowerCase();
			var shown = 0;
			$cards.each(function () {
				var match = term === '' || String($(this).attr('data-abmm-title')).indexOf(term) !== -1;
				this.hidden = !match;
				if (match) shown++;
			});
			$empty.prop('hidden', shown > 0);
			$count.text(term === '' ? String(total) : sprintf(
				/* translators: 1: number of matching menus, 2: total number of menus. */
				__('%1$d of %2$d', 'ashbi-mega-menu'), shown, total
			));
			$results.text(term === '' ? '' : sprintf(
				/* translators: %d: number of menus matching the search. */
				_n('%d menu found', '%d menus found', shown, 'ashbi-mega-menu'), shown
			));
		}
		var prefs = read();
		setView(prefs.view);
		if (prefs.sort === 'name') $sort.val('name');
		sortCards($sort.val());
		$toolbar.prop('hidden', false);
		$toolbar.on('click', '[data-abmm-view]', function () {
			var view = $(this).attr('data-abmm-view');
			setView(view);
			prefs.view = view;
			write(prefs);
		});
		$sort.on('change', function () {
			sortCards($sort.val());
			prefs.sort = $sort.val();
			write(prefs);
		});
		$search.on('input', function () {
			window.clearTimeout(timer);
			timer = window.setTimeout(filter, 80);
		}).on('keydown', function (e) {
			if (e.key === 'Escape' && $search.val()) { e.preventDefault(); $search.val(''); filter(); }
		});
		$('[data-abmm-menu-clear]').on('click', function () {
			$search.val('').trigger('focus');
			filter();
		});
	}

	// "Use as my main menu": one main menu at a time, shown as a badge with Undo.
	function initMainMenu() {
		// The setup guide's button reloads the page; its message is shown again after the reload.
		var reloadKey = 'abmm-main-menu-status';
		var reloaded = '';
		try {
			reloaded = window.sessionStorage.getItem(reloadKey) || '';
			window.sessionStorage.removeItem(reloadKey);
		} catch (e) {
			reloaded = '';
		}
		if (reloaded) setListStatus(reloaded, false, true);

		function apply(data) {
			var current = data && data.active ? String(data.menu_id || '') : '';
			$('[data-abmm-main-menu]').each(function () {
				var isMain = String($(this).attr('data-abmm-main-menu')) === current;
				$(this).find('.abmm-main-menu__on').prop('hidden', !isMain);
				$(this).find('.abmm-main-menu__off').prop('hidden', isMain);
			});
			// The main menu counts as placed; a card placed in a page stays placed.
			$('.abmm-menu-card[data-abmm-placed-elsewhere]').each(function () {
				var $card = $(this);
				var placed = $card.attr('data-abmm-placed-elsewhere') === '1' || String($card.attr('data-menu-id')) === current;
				$card.find('[data-abmm-placed]').prop('hidden', !placed);
				$card.find('[data-abmm-unplaced]').prop('hidden', placed);
			});
		}
		function send(action, menuId, $control, success, done) {
			var data = { action: action, nonce: abmmAdmin.nonce };
			if (menuId) data.menu_id = menuId;
			$control.prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, data).done(function (res) {
				$control.prop('disabled', false);
				if (res && res.success) {
					var message = responseMessage(res, success);
					setListStatus(message, false, false);
					done(res.data || {}, message);
					return;
				}
				setListStatus(responseMessage(res, __('That did not work. Reload the page and try again.', 'ashbi-mega-menu')), true, true);
			}).fail(function (xhr) {
				$control.prop('disabled', false);
				setListStatus(requestErrorMessage(xhr, __('That did not work. Reload the page and try again.', 'ashbi-mega-menu')), true, true);
			});
		}
		$(document).on('click', '[data-abmm-main-menu-set]', function () {
			var $button = $(this);
			var menuId = String($button.attr('data-abmm-main-menu-set'));
			send('abmm_set_main_menu', menuId, $button, __('Visitors now see this menu in your theme\'s main menu spot.', 'ashbi-mega-menu'), function (data, message) {
				// The setup guide moves on to its next step.
				if ($button.is('[data-abmm-main-menu-reload]')) {
					try {
						window.sessionStorage.setItem(reloadKey, message);
					} catch (e) {
						// Private browsing without storage: the page still reloads, without the message.
					}
					window.location.reload();
					return;
				}
				apply(data);
				$('.abmm-main-menu-notice').remove();
				$('[data-abmm-main-menu="' + cssEscape(menuId) + '"] [data-abmm-main-menu-undo]').trigger('focus');
			});
		});
		$(document).on('click', '[data-abmm-main-menu-undo]', function () {
			var $button = $(this);
			var $box = $button.closest('[data-abmm-main-menu]');
			send('abmm_unset_main_menu', '', $button, __('Your theme\'s menu is back.', 'ashbi-mega-menu'), function (data) {
				apply(data);
				$box.find('[data-abmm-main-menu-set]').trigger('focus');
			});
		});
		// The problem notice's "Use another menu" link: move focus to the menu cards, not only the scroll position.
		$(document).on('click', '.abmm-main-menu-notice a[href="#abmm-menu-cards"]', function (event) {
			var $cards = $('#abmm-menu-cards');
			if (!$cards.length) return;
			event.preventDefault();
			$cards.trigger('focus');
		});
		$(document).on('click', '[data-abmm-main-menu-clear]', function () {
			send('abmm_unset_main_menu', '', $(this), __('Your theme\'s menu is back.', 'ashbi-mega-menu'), function (data) {
				apply(data);
				$('.abmm-main-menu-notice').remove();
				$('#abmm-list-status').trigger('focus');
			});
		});
	}

	function initListPage() {
		initMainMenu();
		initBackupRecovery();
		initMenuHistory();
		initNavMenuImport();
		initCardMenus();
		initMenuToolbar();
		// Start from your pages: reveal the picker, then create a draft from the ticked pages.
		var $picker = $('#abmm-page-picker');
		function syncPageCount() {
			var count = $picker.find('input[type="checkbox"]:checked').length;
			/* translators: %d: number of pages selected. */
			$picker.find('.abmm-page-picker__count').text(sprintf(_n('%d page selected', '%d pages selected', count, 'ashbi-mega-menu'), count));
			$picker.find('.abmm-pages-create').prop('disabled', count === 0);
		}
		$('.abmm-pages-choice').on('click', function () {
			var open = $(this).attr('aria-expanded') !== 'true';
			$(this).attr('aria-expanded', open ? 'true' : 'false');
			$picker.prop('hidden', !open);
			syncPageCount();
			if (open) $picker.find('input[type="checkbox"]').first().trigger('focus');
		});
		$picker.on('change', 'input[type="checkbox"]', syncPageCount);
		$picker.on('click', '.abmm-pages-create', function () {
			var ids = $picker.find('input[type="checkbox"]:checked').map(function () { return this.value; }).get();
			if (!ids.length) return;
			var $button = $(this).prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, { action: 'abmm_onboarding', nonce: abmmAdmin.nonce, choice: 'pages', page_ids: ids })
				.done(function (res) {
					if (res && res.success && res.data && res.data.url) { window.location = res.data.url; return; }
					setListStatus(responseMessage(res, S.createError), true, true);
					$button.prop('disabled', false);
				})
				.fail(function (xhr) {
					setListStatus(requestErrorMessage(xhr, S.createError), true, true);
					$button.prop('disabled', false);
				});
		});

		// Setup guide: hide, reopen and the manual "checked on the site" step, saved per administrator.
		$(document).on('click', '[data-guide-action]', function () {
			var $button = $(this).prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, { action: 'abmm_setup_guide', nonce: abmmAdmin.nonce, guide_action: $button.attr('data-guide-action') })
				.done(function (res) {
					if (res && res.success) { window.location.reload(); return; }
					setListStatus(responseMessage(res, S.saveError), true, true);
					$button.prop('disabled', false);
				})
				.fail(function (xhr) {
					setListStatus(requestErrorMessage(xhr, S.saveError), true, true);
					$button.prop('disabled', false);
				});
		});

		$('.abmm-onboarding-choice').on('click', function () {
			var $buttons = $('.abmm-onboarding-choice').prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, {
				action: 'abmm_onboarding',
				nonce: abmmAdmin.nonce,
				choice: $(this).data('choice'),
			}).done(function (res) {
				if (res && res.success && res.data && res.data.url) {
					window.location = res.data.url;
					return;
				}
				setListStatus(responseMessage(res, S.createError), true, true);
				$buttons.prop('disabled', false);
			}).fail(function (xhr) {
				setListStatus(requestErrorMessage(xhr, S.createError), true, true);
				$buttons.prop('disabled', false);
			});
		});

		$('.abmm-create-menu').on('click', function () {
			$('.abmm-create-menu-form').remove();
			var $button = $(this);
			var $form = $(
				'<form class="abmm-create-menu-form">' +
				'<label class="screen-reader-text" for="abmm-new-menu-title">' + esc(S.menuName) + '</label>' +
				'<input id="abmm-new-menu-title" type="text" required maxlength="100" value="' + esc(S.newMenu) + '" />' +
				'<button type="submit" class="button button-primary">' + esc(S.createMenu) + '</button>' +
				'<button type="button" class="button-link abmm-cancel-create">' + esc(S.cancel) + '</button>' +
				'</form>'
			);
			$button.after($form);
			$form.find('input').trigger('focus').select();
		});

		$(document).on('click', '.abmm-cancel-create', function () {
			$(this).closest('.abmm-create-menu-form').remove();
		});

		$(document).on('submit', '.abmm-create-menu-form', function (e) {
			e.preventDefault();
			var $form = $(this);
			var title = $.trim($form.find('input').val());
			if (!title) return;
			var $controls = $form.find('button, input').add('.abmm-create-menu').prop('disabled', true);
			setListStatus(S.creatingMenu, false, false);
			$.post(abmmAdmin.ajaxUrl, {
				action: 'abmm_create_menu',
				nonce: abmmAdmin.nonce,
				title: title,
			}).done(function (res) {
				if (res && res.success && res.data && res.data.url) {
					window.location = res.data.url;
					return;
				}
				setListStatus(responseMessage(res, S.createError), true, true);
			}).fail(function (xhr) {
				setListStatus(requestErrorMessage(xhr, S.createError), true, true);
			}).always(function () {
				$controls.prop('disabled', false);
			});
		});

		$('.abmm-delete-menu').on('click', function () {
			var $button = $(this);
			var id = $button.data('menu-id');
			var title = $button.data('menu-title') || id;
			var $card = $button.closest('.abmm-menu-card');
			if ($card.find('.abmm-archive-confirm').length) return;
			$button.prop('disabled', true).text(S.archiveChecking);
			$.post(abmmAdmin.ajaxUrl, {
				action: 'abmm_menu_references',
				nonce: abmmAdmin.nonce,
				menu_id: id,
			}).done(function (res) {
				if (res && res.success) {
					var refs = res.data || {};
					// Callback replacements preserve literal $ tokens in menu titles.
					var confirmTitle = S.archiveConfirmTitle.replace(/%1\$s/g, function () { return title; });
					var placements = S.archivePlacements.replace(/%([1234])\$d/g, function (_, position) {
						return refs[{ 1: 'blocks', 2: 'widgets', 3: 'shortcodes', 4: 'other' }[position]] || 0;
					});
					var known = Number(refs.known) || 0;
					/* translators: %d: number of known placements. */
					var consequence = known ? sprintf(_n('This menu will disappear from %d place on your site, with no error shown.', 'This menu will disappear from %d places on your site, with no error shown.', known, 'ashbi-mega-menu'), known) : '';
					var $confirm = $(
						'<div class="abmm-archive-confirm' + (known ? ' is-danger' : '') + '" role="alert">' +
						'<strong>' + esc(confirmTitle) + '</strong>' +
						(consequence ? '<p class="abmm-archive-confirm__consequence">' + esc(consequence) + '</p>' : '') +
						(refs.blocks || refs.widgets || refs.shortcodes || refs.other ? '<p>' + esc(placements) + '</p>' : '') +
						'<p>' + esc(refs.warning || '') + '</p>' +
						'<button type="button" class="button ' + (known ? 'abmm-button-danger' : 'button-primary') + ' abmm-confirm-archive">' + esc(S.archiveConfirm) + '</button> ' +
						'<button type="button" class="button abmm-cancel-archive">' + esc(S.cancel) + '</button>' +
						'</div>'
					);
					$card.append($confirm);
					$button.prop('disabled', false).text(S.archiveMenu);
					$confirm.find('.abmm-confirm-archive').trigger('focus');
					return;
				}
				$button.prop('disabled', false).text(S.archiveMenu).trigger('focus');
				setListStatus(responseMessage(res, S.deleteError), true, true);
			}).fail(function (xhr) {
				$button.prop('disabled', false).text(S.archiveMenu).trigger('focus');
				setListStatus(requestErrorMessage(xhr, S.deleteError), true, true);
			});
		});

		$(document).on('click', '.abmm-cancel-archive', function () {
			var $card = $(this).closest('.abmm-menu-card');
			$card.find('.abmm-archive-confirm').remove();
			// Archive lives in the closed "⋯" menu on the dashboard, so focus its button instead.
			var $archive = $card.find('.abmm-delete-menu');
			if ($archive.closest('[hidden]').length) $card.find('.abmm-card-menu__toggle').trigger('focus');
			else $archive.trigger('focus');
		});

		$(document).on('click', '.abmm-confirm-archive', function () {
			var $button = $(this).prop('disabled', true);
			var $card = $button.closest('.abmm-menu-card');
			var id = $card.data('menu-id');
			$.post(abmmAdmin.ajaxUrl, {
				action: 'abmm_delete_menu',
				nonce: abmmAdmin.nonce,
				menu_id: id,
			}).done(function (res) {
				if (res && res.success) {
					setListStatus(responseMessage(res, S.archiveSuccess), false, false);
					$card.fadeOut(200, function () { window.location.reload(); });
					return;
				}
				$button.prop('disabled', false);
				setListStatus(responseMessage(res, S.deleteError), true, true);
			}).fail(function (xhr) {
				$button.prop('disabled', false);
				setListStatus(requestErrorMessage(xhr, S.deleteError), true, true);
			});
		});

		$('.abmm-restore-menu').on('click', function () {
			var $button = $(this).prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, {
				action: 'abmm_restore_menu',
				nonce: abmmAdmin.nonce,
				menu_id: $button.data('menu-id'),
			}).done(function (res) {
				if (res && res.success) {
					setListStatus(responseMessage(res, S.restoreSuccess), false, false);
					window.location.reload();
					return;
				}
				$button.prop('disabled', false);
				setListStatus(responseMessage(res, S.deleteError), true, true);
			}).fail(function (xhr) {
				$button.prop('disabled', false);
				setListStatus(requestErrorMessage(xhr, S.deleteError), true, true);
			});
		});

		$('.abmm-permanent-delete').on('click', function (event) {
			var $button = $(this);
			// The second click of a double-click is not a decision.
			if (event.originalEvent && event.originalEvent.detail > 1) return;
			if (!$button.data('confirmed')) {
				var label = $button.text();
				$button.data('confirmed', true).text(__('Click again to permanently delete', 'ashbi-mega-menu'));
				setTimeout(function () {
					if ($button.prop('disabled')) return;
					$button.data('confirmed', false).text(label);
				}, 5000);
				return;
			}
			$button.prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, {
				action: 'abmm_permanently_delete_menu',
				nonce: abmmAdmin.nonce,
				menu_id: $button.data('menu-id'),
			}).done(function (res) {
				if (res && res.success) {
					$button.closest('.abmm-archive-row').remove();
					setListStatus(responseMessage(res, __('Archived menu permanently deleted.', 'ashbi-mega-menu')), false, false);
					return;
				}
				$button.prop('disabled', false);
				setListStatus(responseMessage(res, S.deleteError), true, true);
			}).fail(function (xhr) {
				$button.prop('disabled', false);
				setListStatus(requestErrorMessage(xhr, S.deleteError), true, true);
			});
		});

		$('.abmm-copy-shortcode').on('click', function () {
			var $btn = $(this);
			var sc = $btn.data('shortcode');
			var old = $btn.text();
			var copyPromise;

			$btn.prop('disabled', true);
			if (navigator.clipboard && navigator.clipboard.writeText) {
				try {
					copyPromise = navigator.clipboard.writeText(sc);
				} catch (error) {
					copyPromise = Promise.reject(error);
				}
			} else {
				copyPromise = new Promise(function (resolve, reject) {
					var $tmp = $('<input>').val(sc).appendTo('body').select();
					var copied = false;
					try {
						copied = document.execCommand('copy');
					} catch (error) {
						copied = false;
					}
					$tmp.remove();
					if (copied) resolve();
					else reject(new Error('Clipboard unavailable'));
				});
			}

			Promise.resolve(copyPromise)
				.then(function () {
					$btn.text(S.copyShortcode);
					setListStatus(S.copyShortcode, false, false);
					setTimeout(function () {
						$btn.text(old);
					}, 1500);
				})
				.catch(function () {
					showClipboardFallback($btn, sc);
				})
				.then(function () {
					$btn.prop('disabled', false);
				});
		});

		$('.abmm-duplicate-menu').on('click', function () {
			var $button = $(this).prop('disabled', true);
			$.post(abmmAdmin.ajaxUrl, {
				action: 'abmm_duplicate_menu',
				nonce: abmmAdmin.nonce,
				menu_id: $button.data('menu-id'),
			}).done(function (res) {
				if (res && res.success && res.data && res.data.url) {
					window.location = res.data.url;
					return;
				}
				$button.prop('disabled', false);
				setListStatus(responseMessage(res, S.duplicateError), true, true);
			}).fail(function (xhr) {
				$button.prop('disabled', false);
				setListStatus(requestErrorMessage(xhr, S.duplicateError), true, true);
			});
		});

		// Export from list page
		$('.abmm-export-menu').on('click', function () {
			var id = $(this).data('menu-id');
			exportMenu(id);
		});

		// Import form
		var importConfirmed = false;
		$('#abmm-import-file, #abmm-import-mode').on('change', function () {
			importConfirmed = false;
			$('#abmm-import-preview').empty().prop('hidden', true);
		});
		$('#abmm-import-form').on('submit', function (e) {
			e.preventDefault();
			var $form = $(this);
			var $file = $('#abmm-import-file');
			var mode = $('#abmm-import-mode').val();

			if (!$file[0].files.length) {
				setImportStatus(S.importInvalid, true);
				return;
			}

			if ($file[0].files[0].size > abmmAdmin.importMaxBytes) {
				setImportStatus(S.importTooLarge.replace('%s', abmmAdmin.importMaxLabel), true); return;
			}
			var fd = new FormData();
			fd.append('action', 'abmm_import_menu');
			fd.append('nonce', abmmAdmin.nonce);
			fd.append('mode', mode);
			fd.append('import_file', $file[0].files[0]);
			if (!importConfirmed) fd.append('preview', '1');

			var $btn = $form.find('button[type="submit"]').prop('disabled', true);
			setImportStatus(importConfirmed ? S.importing : S.preparingImport, false);

			$.ajax({
				url: abmmAdmin.ajaxUrl,
				type: 'POST',
				data: fd,
				processData: false,
				contentType: false,
			}).done(function (res) {
				if (res.success && res.data.preview) {
					setImportStatus('', false);
					renderImportPreview(res.data.preview, function () {
						importConfirmed = true;
						$form.trigger('submit');
					});
				} else if (res.success) {
					setImportStatus(S.importSuccess, false);
					setTimeout(function () {
						window.location.reload();
					}, 800);
				} else {
					setImportStatus(res.data && res.data.message ? res.data.message : S.importError, true);
				}
			}).fail(function (xhr) {
				setImportStatus(requestErrorMessage(xhr, S.importError), true);
			}).always(function () {
				$btn.prop('disabled', false);
			});
		});
	}

	/* ---------- Export helper ---------- */
	function downloadMenuJson(id, json) {
		var blob = new Blob([json], { type: 'application/json' });
		var url = URL.createObjectURL(blob);
		var a = document.createElement('a');
		a.href = url;
		a.download = id + '.abmm.json';
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
		setStatus(S.exportSuccess, false);
	}

	function exportMenu(id) {
		/* The builder must export the visible in-memory state, including unsaved edits. */
		if (state.menuId && String(id) === String(state.menuId) && state.menu) {
			syncSettingsFromForm();
			downloadMenuJson(id, JSON.stringify(getMenu(), null, 2));
			return;
		}
		$.post(abmmAdmin.ajaxUrl, {
			action: 'abmm_export_menu',
			nonce: abmmAdmin.nonce,
			menu_id: id,
		}).done(function (res) {
			if (res.success && res.data.json) {
				downloadMenuJson(id, res.data.json);
			} else {
				setStatus(S.exportError, true);
			}
		}).fail(function () {
			setStatus(S.exportError, true);
		});
	}

	/* ---------- Builder ---------- */
	function isPlainObject(value) {
		return !!value && typeof value === 'object' && !Array.isArray(value);
	}

	function validateBuilderMenu(menu) {
		if (!isPlainObject(menu) || !Array.isArray(menu.items)) return false;
		if (typeof menu.title !== 'undefined' && typeof menu.title !== 'string') return false;
		if (typeof menu.cta !== 'undefined' && !isPlainObject(menu.cta)) return false;
		if (typeof menu.settings !== 'undefined' && !isPlainObject(menu.settings)) return false;

		function validLink(link) {
			return isPlainObject(link);
		}

		function validGroup(group) {
			return isPlainObject(group) &&
				(typeof group.links === 'undefined' || (Array.isArray(group.links) && group.links.every(validLink)));
		}

		function validCategory(category) {
			return isPlainObject(category) &&
				(typeof category.groups === 'undefined' || (Array.isArray(category.groups) && category.groups.every(validGroup))) &&
				(typeof category.links === 'undefined' || (Array.isArray(category.links) && category.links.every(validLink)));
		}

		function validItem(item) {
			return isPlainObject(item) &&
				(typeof item.links === 'undefined' || (Array.isArray(item.links) && item.links.every(validLink))) &&
				(typeof item.categories === 'undefined' || (Array.isArray(item.categories) && item.categories.every(validCategory)));
		}

		return menu.items.every(validItem);
	}

	function failBuilderLoad(message, diagnosticCode) {
		state.loadFailed = true;
		state.menu = null;
		$('.abmm-builder-wrap').addClass('is-load-failed');
		$('#abmm-builder')
			.attr('aria-disabled', 'true')
			.find('input, select, textarea, button')
			.prop('disabled', true);
		$('.abmm-save-menu, #abmm-menu-title').prop('disabled', true);
		$('.abmm-save-status')
			.empty()
			.text(message)
			.addClass('is-visible is-error')
			.attr('role', 'alert');
		$('#abmm-builder-load-error-message').text(message);
		$('#abmm-builder-load-error').prop('hidden', false);
		$('#abmm-builder-load-error-title').trigger('focus');
		if (window.console && console.error) {
			console.error('Ashbi Mega Menu builder load failed: ' + diagnosticCode);
		}
	}

	function refetchBuilderMenu() {
		var $button = $('.abmm-retry-builder-load').prop('disabled', true).text('Retrying…');
		$.post(abmmAdmin.ajaxUrl, {
			action: 'abmm_get_menu',
			nonce: abmmAdmin.nonce,
			menu_id: state.menuId,
		}).done(function (res) {
			if (!res || !res.success || !res.data || !validateBuilderMenu(res.data.menu)) {
				$('#abmm-builder-load-error-message').text(responseMessage(res, S.loadMalformed));
				return;
			}
			try {
				sessionStorage.setItem('abmmRecovered:' + state.menuId, JSON.stringify({
					menu: res.data.menu,
					revision: res.data.revision || '',
				}));
			} catch (error) {
				// The normal server-rendered reload remains available if session storage is unavailable.
			}
			window.location.reload();
		}).fail(function (xhr) {
			$('#abmm-builder-load-error-message').text(requestErrorMessage(xhr, S.loadMalformed));
		}).always(function () {
			$button.prop('disabled', false).text(__('Retry authenticated load', 'ashbi-mega-menu'));
		});
	}

	function modalFocusable($modal) {
		return $modal
			.find('a[href], button:not([disabled]), summary, input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
			.filter(function () { return $(this).is(':visible'); });
	}

	function wordpressDialogIsOpen() {
		return $('.media-modal:visible, #wp-link-wrap:visible').length > 0;
	}

	function restoreResponsiveSheetInertness() {
		if ($('#abmm-builder-sidebar').hasClass('is-open')) {
			$('.abmm-builder__main, .abmm-builder-topbar, .abmm-workflow-nav, .abmm-builder-load-error, #abmm-draft-recovery')
				.attr('aria-hidden', 'true')
				.prop('inert', true);
		}
		if ($('#abmm-mega-editor').attr('role') === 'dialog') {
			$('.abmm-builder-topbar, .abmm-workflow-nav, .abmm-builder__sidebar, .abmm-builder__main > *:not(#abmm-mega-editor), .abmm-builder-load-error, #abmm-draft-recovery')
				.attr('aria-hidden', 'true')
				.prop('inert', true);
		}
	}

	function setBuilderBackgroundInert(active) {
		var $background = $('.abmm-builder, .abmm-builder-topbar, .abmm-workflow-nav, .abmm-builder-load-error, #abmm-draft-recovery');
		$background.each(function () {
			var $element = $(this);
			if (active) {
				$element.data('abmmPreviousAriaHidden', $element.attr('aria-hidden'));
				$element.attr('aria-hidden', 'true').prop('inert', true);
			} else {
				var previous = $element.data('abmmPreviousAriaHidden');
				if (typeof previous === 'undefined' || previous === null) $element.removeAttr('aria-hidden');
				else $element.attr('aria-hidden', previous);
				$element.removeData('abmmPreviousAriaHidden').prop('inert', false);
			}
		});
		$('body').toggleClass('abmm-modal-open', active);
	}

	function openBuilderModal(selector, opener, initialSelector) {
		var $modal = $(selector);
		state.activeModal = selector;
		state.modalOpener = opener || document.activeElement;
		$modal.prop('hidden', false);
		setBuilderBackgroundInert(true);
		setTimeout(function () {
			var $initial = initialSelector ? $modal.find(initialSelector).filter(':visible').first() : $();
			var $focusTarget = $initial.length ? $initial : modalFocusable($modal).first();
			if ($focusTarget.length) $focusTarget.trigger('focus');
		}, 0);
	}

	function closeBuilderModal(selector) {
		var $modal = $(selector);
		$modal.prop('hidden', true);
		if (state.activeModal === selector) {
			var opener = state.modalOpener;
			state.activeModal = '';
			state.modalOpener = null;
			setBuilderBackgroundInert(false);
			restoreResponsiveSheetInertness();
			if (opener && document.documentElement.contains(opener) && !$(opener).prop('disabled')) {
				setTimeout(function () { $(opener).trigger('focus'); }, 0);
			}
		}
	}

	function bindModalKeyboard() {
		$(document).on('keydown.abmmModal', function (event) {
			if (!state.activeModal || wordpressDialogIsOpen()) return;
			var $modal = $(state.activeModal);
			if (!$modal.length || $modal.prop('hidden')) return;
			if (event.key === 'Escape') {
				event.preventDefault();
				if (state.activeModal === '#abmm-icon-modal') closeIconModal();
				else closeBuilderModal(state.activeModal);
				return;
			}
			if (event.key !== 'Tab') return;
			var $focusable = modalFocusable($modal);
			if (!$focusable.length) {
				event.preventDefault();
				return;
			}
			var first = $focusable[0];
			var last = $focusable[$focusable.length - 1];
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				$(last).trigger('focus');
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				$(first).trigger('focus');
			}
		});
	}

	function bindExitRecovery() {
		$('.abmm-guarded-exit').on('click', function (event) {
			if (!hasUnsavedChanges()) return;
			event.preventDefault();
			persistLocalDraft();
			state.pendingExitUrl = $(this).attr('href');
			if (state.draftStoreFailed) {
				$('#abmm-exit-dialog-description').text(__('This browser could not keep a copy, so leaving now loses these changes. Save them first.', 'ashbi-mega-menu'));
			}
			openBuilderModal('#abmm-exit-dialog', this, '.abmm-save-and-leave');
		});
		$('.abmm-stay-builder, .abmm-exit-dialog__backdrop').on('click', function () {
			closeBuilderModal('#abmm-exit-dialog');
		});
		$('.abmm-leave-builder').on('click', function () {
			persistLocalDraft();
			state.allowExit = true;
			window.location = state.pendingExitUrl || $('.abmm-back').attr('href');
		});
		$('.abmm-save-and-leave').on('click', function () {
			closeBuilderModal('#abmm-exit-dialog');
			state.exitAfterSave = true;
			saveMenu();
		});
		// Every other way out: admin menu links, Back, closing the tab.
		window.addEventListener('beforeunload', function (event) {
			if (state.allowExit || !hasUnsavedChanges()) return;
			persistLocalDraft();
			event.preventDefault();
			event.returnValue = '';
		});
		window.addEventListener('pagehide', persistLocalDraft);
	}

	function builderPanelIsNarrow() {
		return window.matchMedia && window.matchMedia('(max-width: 1199px)').matches;
	}

	function megaEditorIsNarrow() {
		return window.matchMedia && window.matchMedia('(max-width: 760px)').matches;
	}

	function updateBuilderSheetBodyLock() {
		var sheetOpen = $('#abmm-builder-sidebar').hasClass('is-open') || $('#abmm-mega-editor').attr('role') === 'dialog';
		$('html, body').toggleClass('abmm-builder-sheet-open', sheetOpen);
	}

	function setMegaEditorBackgroundInert(active) {
		var $background = $('.abmm-builder-topbar, .abmm-workflow-nav, .abmm-builder__sidebar, .abmm-builder__main > *:not(#abmm-mega-editor), .abmm-builder-load-error, #abmm-draft-recovery');
		$background.each(function () {
			var $element = $(this);
			if (active) {
				$element.data('abmmPreviousMegaEditorAriaHidden', $element.attr('aria-hidden'));
				$element.attr('aria-hidden', 'true').prop('inert', true);
			} else {
				var previous = $element.data('abmmPreviousMegaEditorAriaHidden');
				if (typeof previous === 'undefined' || previous === null) $element.removeAttr('aria-hidden');
				else $element.attr('aria-hidden', previous);
				$element.removeData('abmmPreviousMegaEditorAriaHidden').prop('inert', false);
			}
		});
	}

	function setBuilderPanelBackgroundInert(active) {
		var $background = $('.abmm-builder__main, .abmm-builder-topbar, .abmm-workflow-nav, .abmm-builder-load-error, #abmm-draft-recovery');
		$background.each(function () {
			var $element = $(this);
			if (active) {
				$element.data('abmmPreviousPanelAriaHidden', $element.attr('aria-hidden'));
				$element.attr('aria-hidden', 'true').prop('inert', true);
			} else {
				var previous = $element.data('abmmPreviousPanelAriaHidden');
				if (typeof previous === 'undefined' || previous === null) $element.removeAttr('aria-hidden');
				else $element.attr('aria-hidden', previous);
				$element.removeData('abmmPreviousPanelAriaHidden').prop('inert', false);
			}
		});
	}

	function syncMegaEditorSheetState() {
		var $editor = $('#abmm-mega-editor');
		var $backdrop = $('#abmm-builder-panel-backdrop');
		if (!$editor.length || $editor.prop('hidden')) return;

		var narrow = megaEditorIsNarrow();
		var isSheet = $editor.attr('role') === 'dialog';
		if (narrow) {
			if (!isSheet) {
				setMegaEditorBackgroundInert(true);
				$editor.attr({ role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'abmm-mega-editor-eyebrow abmm-mega-editor-title' });
			}
			$backdrop.prop('hidden', false).attr('aria-hidden', 'false');
		} else if (isSheet) {
			setMegaEditorBackgroundInert(false);
			$editor.removeAttr('role aria-modal aria-labelledby');
			if (!$('#abmm-builder-sidebar').hasClass('is-open')) {
				$backdrop.prop('hidden', true).attr('aria-hidden', 'true');
			}
		}
		updateBuilderSheetBodyLock();
	}

	function closeBuilderPanel(returnFocus) {
		var $sidebar = $('#abmm-builder-sidebar');
		var $backdrop = $('#abmm-builder-panel-backdrop');
		if (!$sidebar.length) return;
		if (!$sidebar.hasClass('is-open') && $sidebar.attr('role') !== 'dialog') return;
		$sidebar.removeClass('is-open');
		$sidebar.removeAttr('role aria-modal');
		$backdrop.prop('hidden', true).attr('aria-hidden', 'true');
		$('.abmm-builder-panel-toggle').attr('aria-expanded', 'false');
		setBuilderPanelBackgroundInert(false);
		updateBuilderSheetBodyLock();
		if (returnFocus && state.builderPanelOpener && document.documentElement.contains(state.builderPanelOpener)) {
			setTimeout(function () {
				$(state.builderPanelOpener).trigger('focus');
			}, 0);
		}
		state.builderPanelOpener = null;
	}

	function openBuilderPanel(opener) {
		var $sidebar = $('#abmm-builder-sidebar');
		var $backdrop = $('#abmm-builder-panel-backdrop');
		if (!$sidebar.length || !builderPanelIsNarrow()) return;
		if ($('#abmm-mega-editor').attr('role') === 'dialog') closeMegaEditor();
		state.builderPanelOpener = opener || document.activeElement;
		$sidebar.addClass('is-open');
		$sidebar.attr({ role: 'dialog', 'aria-modal': 'true' });
		$backdrop.prop('hidden', false).attr('aria-hidden', 'false');
		$('.abmm-builder-panel-toggle').attr('aria-expanded', 'true');
		setBuilderPanelBackgroundInert(true);
		updateBuilderSheetBodyLock();
		setTimeout(function () {
			$sidebar.find('.abmm-builder-panel-close').trigger('focus');
		}, 0);
	}

	function initBuilderPanel() {
		var $toggle = $('.abmm-builder-panel-toggle');
		var $sidebar = $('#abmm-builder-sidebar');
		var $backdrop = $('#abmm-builder-panel-backdrop');
		if (!$toggle.length || !$sidebar.length || !$backdrop.length) return;

		$toggle.off('.abmmBuilderPanel').on('click.abmmBuilderPanel', function () {
			if ($sidebar.hasClass('is-open')) closeBuilderPanel(true);
			else openBuilderPanel(this);
		});
		$sidebar.find('.abmm-builder-panel-close').off('.abmmBuilderPanel').on('click.abmmBuilderPanel', function () {
			closeBuilderPanel(true);
		});
		$backdrop.off('.abmmBuilderPanel').on('click.abmmBuilderPanel', function () {
			if ($('#abmm-mega-editor').attr('role') === 'dialog') closeMegaEditor();
			else closeBuilderPanel(true);
		});
		$(document).off('keydown.abmmBuilderPanel').on('keydown.abmmBuilderPanel', function (event) {
			/* Native WordPress dialogs and the plugin's existing dialogs own focus
			 * while they are open; do not let the responsive sheet handler compete. */
			if (wordpressDialogIsOpen() || state.activeModal) return;
			var $sheet = $('#abmm-mega-editor[role="dialog"]');
			if (!$sheet.length) $sheet = $('#abmm-builder-sidebar[role="dialog"]');
			if (event.key === 'Escape') {
				/* Dismiss the topmost nested sheet first when editing starts from the
				 * settings sheet. The settings sheet remains available underneath it. */
				if ($sheet.is('#abmm-mega-editor')) {
					event.preventDefault();
					closeMegaEditor();
				} else if ($sidebar.hasClass('is-open')) {
					event.preventDefault();
					closeBuilderPanel(true);
				}
				return;
			}
			if (event.key !== 'Tab' || !$sheet.length) return;
			var $focusable = modalFocusable($sheet);
			if (!$focusable.length) {
				event.preventDefault();
				return;
			}
			var first = $focusable[0];
			var last = $focusable[$focusable.length - 1];
			var activeInside = document.activeElement && $.contains($sheet[0], document.activeElement);
			if (!activeInside) {
				event.preventDefault();
				$(event.shiftKey ? last : first).trigger('focus');
			} else if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				$(last).trigger('focus');
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				$(first).trigger('focus');
			}
		});
		$(window).off('resize.abmmBuilderPanel').on('resize.abmmBuilderPanel', function () {
			if (!builderPanelIsNarrow()) closeBuilderPanel(false);
			syncMegaEditorSheetState();
		});
	}

	function initBuilder() {
		var $builder = $('#abmm-builder');
		if (!$builder.length) return;

		state.menuId = $builder.attr('data-menu-id') || '';
		state.serverRevision = String($builder.data('menu-revision') || '');
		$('.abmm-retry-builder-load').on('click', function () {
			refetchBuilderMenu();
		});
		var menuJson = document.getElementById('abmm-menu-data');
		var recovered = null;
		try {
			recovered = JSON.parse(sessionStorage.getItem('abmmRecovered:' + state.menuId) || 'null');
			sessionStorage.removeItem('abmmRecovered:' + state.menuId);
		} catch (error) {
			recovered = null;
		}
		if (recovered && validateBuilderMenu(recovered.menu)) {
			state.menu = recovered.menu;
			state.serverRevision = recovered.revision || state.serverRevision;
		} else {
			if (!menuJson) {
				failBuilderLoad(S.loadMalformed, 'missing-transport');
				return;
			}
			try {
				state.menu = JSON.parse(menuJson.textContent || '');
			} catch (e) {
				failBuilderLoad(S.loadMalformed, 'malformed-json');
				return;
			}
		}
		if (!validateBuilderMenu(state.menu)) {
			failBuilderLoad(S.loadIncompatible, 'schema-mismatch');
			return;
		}
		if (typeof state.menu.title === 'undefined') state.menu.title = '';
		if (!state.menu.cta) state.menu.cta = {};
		if (!state.menu.settings) state.menu.settings = {};

		$('.abmm-color').each(function () {
			var input = this;
			$(input).wpColorPicker({
				change: function (event, ui) { onColorPickerChange(input, ui); },
				clear: function () { onColorPickerChange(input, null); },
			});
		});
		state.family = readFamily(state.menu.settings);
		applyFamilyToForm();
		bindFamilyControls();

		initWpLink();
		initPopovers();
		initMoreMenu();
		initBuilderSections();
		initSaveShortcut();
		initHistory();
		refreshPlacedState();
		// A stored setting with no control can still be removed, through the normal save.
		if (window.ABMMAdvanced) {
			window.ABMMAdvanced.onRemove = function (key) {
				syncSettingsFromForm();
				if (key.indexOf('brand.') === 0) {
					if (getMenu().brand) delete getMenu().brand[key.slice(6)];
				} else {
					delete getMenu().settings[key];
				}
				markDirtyState();
				renderPreview();
				renderDesignWarnings();
				setStatus(__('Removed. Save to apply it.', 'ashbi-mega-menu'), false);
			};
		}
		$('.abmm-copy-placement').on('click', function () {
			var $button = $(this), shortcode = String($button.attr('data-shortcode'));
			if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(shortcode).then(function () { setStatus(S.copyShortcode, false); }, function () { showClipboardFallback($button, shortcode); });
			} else showClipboardFallback($button, shortcode);
		});
		initBuilderPanel();

		initPreviewZoom();
		$('.abmm-preview-viewports').on('click', '[data-abmm-preview-viewport]', function () {
			state.previewViewport = String($(this).data('abmm-preview-viewport') || 'desktop');
			deviceFrame.failed = false;
			state.previewDrill = 'root';
			state.previewItemId = null;
			state.previewCategoryId = '';
			// Show the drawer straight away so tablet and phone previews show the menu, not just a hamburger.
			state.previewMobileOpen = state.previewViewport !== 'desktop';
			$('.abmm-preview-viewports [data-abmm-preview-viewport]')
				.removeClass('is-active')
				.attr('aria-pressed', 'false');
			$(this).addClass('is-active').attr('aria-pressed', 'true');
			$('.abmm-preview-shell').attr('data-abmm-preview-viewport', state.previewViewport);
			renderPreview();
			// Each device returns to its own remembered view (Fit the first time).
			applyPreviewZoom();
			if (previewCanvas) previewCanvas.restore();
		});

		var designSelectors = [
			'#abmm-menu-title',
			'#abmm-cta-show',
			'#abmm-cta-label',
			'#abmm-cta-url',
			'#abmm-cta-target',
			'#abmm-cta-rel',
			'#abmm-cta-class',
			'#abmm-brand-show',
			'#abmm-brand-title',
			'#abmm-brand-url',
			'#abmm-brand-logo-url',
			'#abmm-brand-logo-dark-url',
			'#abmm-brand-alt',
			'#abmm-brand-logo-height',
			'#abmm-presentation',
			'#abmm-layout',
			'#abmm-nav-align',
			'#abmm-grid-cols',
			'#abmm-icon-inherit-text',
			'#abmm-icon-size',
			'#abmm-icon-radius',
			'#abmm-full-width',
			'#abmm-panel-width',
			'#abmm-sidebar-width',
			'#abmm-border-radius',
			'#abmm-shadow',
			'#abmm-cta-style',
			'#abmm-panel-title-align',
			'#abmm-uppercase-cats',
			'#abmm-show-cat-desc',
			'#abmm-render-mode',
			'#abmm-classic-toggle-label',
			'#abmm-mobile-enhancements',
			'#abmm-header-transparent',
			'#abmm-header-z-index',
			'#abmm-look-accent',
		].join(', ');

		// Fonts and dropdown height.
		$('#abmm-builder').on('change input', '[data-abmm-style-key]', function () {
			syncStyleFields();
			syncSettingsFromForm();
			renderPreview();
		});
		$('#abmm-builder').on('click', '[data-abmm-style-reset]', function () {
			var $group = $('[data-abmm-style-group="' + $(this).attr('data-abmm-style-reset') + '"]');
			$group.find('[data-abmm-style-key]').each(function () {
				$(this).val($(this).attr('data-abmm-style-key') === 'panel_height' ? 520 : '');
			});
			syncStyleFields();
			syncSettingsFromForm();
			renderPreview();
			setStatus(__('Reset to default.', 'ashbi-mega-menu'), false);
		});

		// A live menu's look changes for visitors on save, so ask first. A browser fires
		// both input and change for one choice, and only the first one differs.
		$('#abmm-render-mode').data('abmmLook', String($('#abmm-render-mode').val() || '')).on('change input', function () {
			var $look = $(this);
			var chosen = String($look.val() || '');
			var previous = String($look.data('abmmLook') || '');
			if (chosen === previous) return;
			if (menuIsPlaced() && !window.confirm(S.lookConfirm)) {
				$look.val(previous);
				return;
			}
			$look.data('abmmLook', chosen);
		});

		$(designSelectors).on('change input', function () {
			if ($(this).is('#abmm-render-mode')) {
				$('.abmm-classic-notice').prop('hidden', $(this).val() !== 'emm-classic');
			}
			if (
				$(this).is(
					'#abmm-layout, #abmm-nav-align, #abmm-grid-cols, #abmm-full-width, #abmm-panel-width, #abmm-sidebar-width, #abmm-border-radius, #abmm-shadow, #abmm-cta-style, #abmm-panel-title-align, #abmm-uppercase-cats, #abmm-show-cat-desc'
				)
			) {
				/* keep preset unless colors were edited */
			}
			if ($(this).is('#abmm-full-width')) {
				syncFullWidthField();
			}
			if ($(this).is('#abmm-icon-inherit-text')) {
				syncIconInheritField();
			}
			if ($(this).is('#abmm-brand-show, #abmm-cta-show')) {
				syncOptionalFeatureFields();
			}
			syncSettingsFromForm();
			renderPreview();
		});

		$('#abmm-preset-grid').on('click', 'button.abmm-preset-card', function () {
			var key = $(this).data('preset');
			var values = $(this).attr('data-values');
			try {
				values = values ? JSON.parse(values) : null;
			} catch (err) {
				values = null;
			}
			if (familyLookOn()) {
				var older = getMenu().settings || {};
				family().look = '';
				restoreOlderFields(older);
				applyFamilyToForm();
				// The style the menu had: back exactly as it was.
				if (key === older.preset) {
					applyPreset(key, null);
					syncSettingsFromForm();
					renderPreview();
					return;
				}
			}
			if (key === 'custom') {
				if (state.customColors) applyPreset('custom', state.customColors);
				return;
			}
			var replaced = $('#abmm-preset').val() === 'custom' ? currentPresetValues() : null;
			if (replaced) state.customColors = replaced;
			applyPreset(key, values);
			if (replaced) {
				setUndoStatus(__('Preset applied. Your custom colors were replaced; the Custom card brings them back.', 'ashbi-mega-menu'), function () {
					applyPreset('custom', replaced);
				});
			}
		});

		renderNavItems();
		syncFullWidthField();
		syncIconInheritField();
		syncOptionalFeatureFields();
		syncStyleFields();
		// A menu switched to the Ashbi look still shows Site look, but not the Classic options.
		if ($('#abmm-render-mode').length) $('.abmm-classic-notice').prop('hidden', $('#abmm-render-mode').val() !== 'emm-classic');
		renderPreview();
		captureSavedState();
		renderReadiness();
		checkLocalDraft();
		bindModalKeyboard();
		bindExitRecovery();
		bindBuilderEvents();
		initFeaturedEditor();
		initIconModal();

		// Export current menu from builder
		$('.abmm-export-current-menu').on('click', function () {
			exportMenu(state.menuId);
		});

		$('.abmm-readiness-issues').on('click', 'button', function () {
			var field = document.getElementById($(this).data('field'));
			// The checklist is on the Place step and fixes are on others. A hidden
			// field cannot take focus, so open its step and any disclosure around it.
			var section = field ? $(field).closest('[data-abmm-builder-section-panel]').data('abmm-builder-section-panel') : '';
			setBuilderSection(String(section || 'content'));
			if (field) $(field).parents('details').prop('open', true);
			if (openIssueTarget($(this).data('issue'), this)) return;
			// An issue inside one dropdown opens that dropdown's content editor,
			// then goes to the field to fix when the editor has one.
			var itemIndex = parseInt($(this).attr('data-item'), 10);
			var item = getMenu().items[itemIndex];
			if (item && item.type === 'mega') {
				if (state.editingItemIndex !== itemIndex) {
					if (state.editingItemIndex >= 0) closeMegaEditor();
					openMegaEditor(itemIndex, this);
				}
				if (field && $(field).closest('#abmm-mega-editor').length) {
					setTimeout(function () {
						if (field.scrollIntoView) field.scrollIntoView({ behavior: 'smooth', block: 'center' });
						field.focus({ preventScroll: true });
					}, 250);
				}
				return;
			}
			if (field) {
				if (field.scrollIntoView) field.scrollIntoView({ behavior: 'smooth', block: 'center' });
				field.focus();
			}
		});
	}

	// Goes to the exact row a checklist issue is about. False when it has no row.
	function openIssueTarget(issue, opener) {
		if (!issue || typeof issue.item !== 'number' || !issue.kind) return false;
		var item = getMenu().items[issue.item];
		if (!item) return false;
		function focusField($target) {
			if (!$target.length) return;
			if ($target[0].scrollIntoView) $target[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
			$target.trigger('focus');
		}
		if (issue.kind === 'top') {
			if (state.editingItemIndex >= 0) closeMegaEditor();
			var $navRow = $('#abmm-nav-items .abmm-nav-item-row').eq(issue.item);
			expandNavRow($navRow, true);
			focusField($navRow.find('.abmm-nav-url'));
			return true;
		}
		if (state.editingItemIndex !== issue.item) {
			if (state.editingItemIndex >= 0) closeMegaEditor();
			openMegaEditor(issue.item, opener);
		}
		if (issue.kind === 'group') selectCategory(issue.cat);
		setTimeout(function () {
			var $row = issue.kind === 'group'
				? $('#abmm-cat-detail .abmm-group-block').eq(issue.group).find('.abmm-link-row').eq(issue.linkIndex)
				: $('#abmm-features-link-list .abmm-link-row').eq(issue.linkIndex);
			focusField($row.find('.abmm-link-url'));
		}, 250);
		return true;
	}

	function bindBuilderEvents() {
		// "I've checked it" on the Check step. Stays on the page, so unsaved edits are safe.
		$(document).on('click', '[data-abmm-check]', function () {
			var $button = $(this).prop('disabled', true);
			var action = String($button.attr('data-abmm-check'));
			$.post(abmmAdmin.ajaxUrl, { action: 'abmm_setup_guide', nonce: abmmAdmin.nonce, guide_action: action })
				.done(function (res) {
					$button.prop('disabled', false);
					if (!res || !res.success) {
						setStatus(responseMessage(res, S.saveError), true);
						return;
					}
					$('[data-abmm-check]').each(function () {
						$(this).prop('hidden', String($(this).attr('data-abmm-check')) === action);
					});
					$('[data-abmm-check]').not('[hidden]').trigger('focus');
				})
				.fail(function (xhr) {
					$button.prop('disabled', false);
					setStatus(requestErrorMessage(xhr, S.saveError), true);
				});
		});

		$(document).on('click', '.abmm-move-item', function () {
			var $button = $(this);
			if ($button.prop('disabled')) return;
			var direction = $button.hasClass('abmm-move-up') ? -1 : 1;
			var $row = $button.closest('.abmm-nav-item-row, .abmm-cat-row, .abmm-group-block, .abmm-link-row');
			var index = $row.index();
			var collection = null;
			var rerender = null;
			var label = __('Item', 'ashbi-mega-menu');
			if ($row.hasClass('abmm-nav-item-row')) {
				collection = getMenu().items; rerender = renderNavItems; label = __('Navigation item', 'ashbi-mega-menu');
			} else if ($row.hasClass('abmm-cat-row')) {
				var current = getMenu().items[state.editingItemIndex];
				collection = current && current.categories; rerender = renderCatList; label = __('Category', 'ashbi-mega-menu');
			} else if ($row.hasClass('abmm-group-block')) {
				var item = getMenu().items[state.editingItemIndex];
				var category = item && item.categories[state.editingCatIndex];
				collection = category && category.groups; rerender = renderCatDetail; label = __('Column', 'ashbi-mega-menu');
			} else if ($row.hasClass('abmm-link-row')) {
				var $group = $row.closest('.abmm-group-block');
				if ($group.length) {
					var itemForGroup = getMenu().items[state.editingItemIndex];
					var catForGroup = itemForGroup && itemForGroup.categories[state.editingCatIndex];
					var group = catForGroup && (catForGroup.groups || []).find(function (candidate) { return candidate.id === $group.data('id'); });
					collection = group && group.links; rerender = renderCatDetail; label = __('Link', 'ashbi-mega-menu');
				} else {
					var featureItem = getMenu().items[state.editingItemIndex];
					collection = featureItem && featureItem.links; rerender = renderFeaturesLinkList; label = __('Feature link', 'ashbi-mega-menu');
				}
			}
			if (!moveCollectionItem(collection, index, direction)) return;
			if ($row.hasClass('abmm-cat-row')) {
				if (state.editingCatIndex === index) state.editingCatIndex = index + direction;
				else if (state.editingCatIndex === index + direction) state.editingCatIndex = index;
			}
			rerender();
			renderPreview();
			announceReorder(label, index + direction + 1, collection.length);
			setTimeout(function () {
				var selector = direction < 0 ? '.abmm-move-up' : '.abmm-move-down';
				var listSelector = $row.hasClass('abmm-nav-item-row') ? '#abmm-nav-items' :
					($row.hasClass('abmm-cat-row') ? '#abmm-cat-list' :
					($row.hasClass('abmm-group-block') ? '#abmm-group-list' :
					($row.closest('.abmm-group-block').length ? '.abmm-group-block[data-id="' + $row.closest('.abmm-group-block').data('id') + '"] .abmm-group-link-list' : '#abmm-features-link-list')));
				var $controls = $(listSelector).children().eq(index + direction)
					.find('.abmm-reorder-controls').first().find('.abmm-move-item:not(:disabled)');
				var $preferred = $controls.filter(selector);
				// At the first/last position the clicked direction becomes disabled.
				// Keep focus on this item's remaining move control after rerendering.
				var $target = ($preferred.length ? $preferred : $controls).first();
				revealInRowMenu($target);
				$target.trigger('focus');
			}, 0);
		});

		$('#abmm-cat-list').on('click keydown', '.abmm-select-category', function (event) {
			if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			selectCategory($(this).closest('.abmm-cat-row').index());
			$('#abmm-cat-list .abmm-select-category').attr('aria-pressed', 'false');
			$(this).attr('aria-pressed', 'true');
		});

		$('.abmm-add-nav-item').on('click', function () {
			var id = uid();
			getMenu().items.push({
				id: id,
				label: __('New Item', 'ashbi-mega-menu'),
				url: '#',
				type: 'link',
			});
			state.expandedNavId = id;
			renderNavItems();
			renderPreview();
			setTimeout(function () {
				$('#abmm-nav-items .abmm-nav-item-row').last().find('.abmm-nav-label').trigger('focus').select();
			}, 0);
		});

		// Rows open from the chevron (keyboard) or a click on the row's summary.
		$('#abmm-nav-items').on('click', '.abmm-nav-item-row__toggle', function () {
			var $row = $(this).closest('.abmm-nav-item-row');
			expandNavRow($row, !$row.hasClass('is-expanded'));
		});
		$('#abmm-nav-items').on('click', '.abmm-nav-item-row__summary', function () {
			var $row = $(this).closest('.abmm-nav-item-row');
			expandNavRow($row, !$row.hasClass('is-expanded'));
			if ($row.hasClass('is-expanded')) $row.find('.abmm-nav-label').trigger('focus');
		});

		$('.abmm-save-menu').on('click', saveMenu);

		$('#abmm-nav-items').on('click', '.abmm-remove-nav', function () {
			var items = getMenu().items, id = $(this).closest('.abmm-nav-item-row').data('id');
			var index = items.findIndex(function (it) { return it.id === id; }); if (index < 0) return;
			var removed = items.splice(index, 1)[0]; if (state.editingItemIndex >= 0) closeMegaEditor();
			renderNavItems(); renderPreview();
			focusAfterRemove($('#abmm-nav-items .abmm-nav-item-row'), index, '.abmm-remove-nav', $('.abmm-add-nav-item'));
			setUndoStatus(__('Navigation item removed.', 'ashbi-mega-menu'), function () { getMenu().items.splice(index, 0, removed); renderNavItems(); renderPreview(); setStatus(__('Navigation item restored.', 'ashbi-mega-menu'), false); });
		});

		$('#abmm-nav-items').on('change input', '.abmm-nav-label, .abmm-nav-url, .abmm-nav-type, .abmm-link-target, .abmm-link-rel, .abmm-link-class, .abmm-link-no-link', function () {
			var $row = $(this).closest('.abmm-nav-item-row');
			var id = $row.data('id');
			var item = getMenu().items.find(function (it) {
				return it.id === id;
			});
			if (!item) return;

			item.label = $row.find('.abmm-nav-label').val();
			// Only write what the row can show: a rename must not wipe stored link details.
			var $navUrl = $row.find('.abmm-nav-url');
			if ($navUrl.length) {
				item.url = $navUrl.val();
				readLinkOptions($row, item);
			}
			$row.find('.abmm-nav-item-row__title').text(item.label || __('Untitled item', 'ashbi-mega-menu'));
			$row.find('.abmm-nav-item-row__url').text(navSummaryText(item)).toggleClass('is-no-link', hasNoLinkOnPurpose(item));
			$row.find('.abmm-nav-item-row__toggle').attr('aria-label', navToggleLabel(item, $row.index()));
			var navName = navItemName(item, $row.index());
			relabelRowControls($row, '.abmm-nav-item-row', sprintf(__('navigation item %s', 'ashbi-mega-menu'), navName), {
				/* translators: %s: menu item name. */
				'.abmm-duplicate-nav': sprintf(__('Duplicate navigation item %s', 'ashbi-mega-menu'), navName),
				/* translators: %s: menu item name. */
				'.abmm-remove-nav': sprintf(__('Remove navigation item %s', 'ashbi-mega-menu'), navName),
			});
			var newType = $row.find('.abmm-nav-type').val();
			if (newType !== item.type) {
				item.type = newType;
				if (newType === 'mega') {
					// A new dropdown starts on Simple columns. Categories it already has stay as they are.
					if (!item.mega_style) item.mega_style = (item.categories || []).length ? 'platforms' : 'features';
					if (!item.columns) item.columns = item.mega_style === 'features' ? 2 : 3;
					if (!item.categories) item.categories = [];
					if (!item.links) item.links = [];
				}
				state.expandedNavId = item.id;
				renderNavItems();
				// The row is rebuilt for the new type; keep focus on its type field.
				$('#abmm-nav-items .abmm-nav-item-row').filter(function () { return $(this).data('id') === id; }).find('.abmm-nav-type').trigger('focus');
			}
			renderPreview();
		});

		$('#abmm-nav-items').on('click', '.abmm-edit-mega', function () {
			var id = $(this).closest('.abmm-nav-item-row').data('id');
			var idx = getMenu().items.findIndex(function (it) {
				return it.id === id;
			});
			if (idx < 0) return;
			// From the inspector drawer, step out of the drawer so the content
			// editor below the preview is visible; Done returns to the drawer toggle.
			var opener = this;
			if ($('#abmm-builder-sidebar').hasClass('is-open') && !megaEditorIsNarrow()) {
				opener = $('.abmm-builder-panel-toggle').filter(':visible')[0] || opener;
				closeBuilderPanel(false);
			}
			openMegaEditor(idx, opener);
		});

		$('#abmm-nav-items').on('click', '.abmm-duplicate-nav', function () {
			var items = getMenu().items;
			var id = $(this).closest('.abmm-nav-item-row').data('id');
			var index = items.findIndex(function (item) { return item.id === id; });
			if (index < 0) return;
			var copy = duplicateMenuItem(items[index]);
			items.splice(index + 1, 0, copy);
			state.expandedNavId = copy.id;
			renderNavItems();
			renderPreview();
			/* translators: %s: name of the duplicated menu item. */
			setStatus(sprintf(__('Duplicated %s. Review the copy before saving.', 'ashbi-mega-menu'), items[index].label || __('menu item', 'ashbi-mega-menu')), false);
			setTimeout(function () {
				$('#abmm-nav-items .abmm-nav-item-row').eq(index + 1).find('.abmm-nav-label').trigger('focus').select();
			}, 0);
		});

		$('.abmm-close-mega-editor').on('click', closeMegaEditor);

		$('.abmm-mega-style-card').on('click', function () {
			var item = getMenu().items[state.editingItemIndex];
			if (!item) return;
			item.mega_style = $(this).data('style');
			var hidden = 0;
			if (item.mega_style === 'features') {
				(item.categories || []).forEach(function (cat) {
					(cat.groups || []).forEach(function (group) { hidden += (group.links || []).length; });
				});
			} else {
				hidden = (item.links || []).length;
			}
			if (item.mega_style === 'features' && (!item.columns || item.columns === 3)) {
				item.columns = 2;
			}
			if (item.mega_style === 'platforms' && (!item.columns || item.columns === 2)) {
				item.columns = 3;
			}
			syncMegaEditorUI();
			renderPreview();
			if (hidden) {
				/* translators: %d: number of links. */
				setStatus(sprintf(_n('%d link from the other layout is hidden but kept. Switch back to see it.', '%d links from the other layout are hidden but kept. Switch back to see them.', hidden, 'ashbi-mega-menu'), hidden), false);
			}
		});

		$('#abmm-mega-item-columns').on('change', function () {
			var item = getMenu().items[state.editingItemIndex];
			if (!item) return;
			item.columns = parseInt($(this).val(), 10) || 2;
			renderPreview();
		});

		$('#abmm-hide-category-bar').on('change', function () {
			var item = getMenu().items[state.editingItemIndex];
			if (!item) return;
			item.hide_category_bar = $(this).is(':checked') && (item.categories || []).length === 1;
			renderPreview();
		});

		$('.abmm-add-feature-link').on('click', function () {
			var item = getMenu().items[state.editingItemIndex];
			if (!item) return;
			if (!item.links) item.links = [];
			item.links.push({
				id: uid(),
				label: __('New Link', 'ashbi-mega-menu'),
				url: '#',
				icon: 'link',
				icon_url: '',
				icon_color: '',
				icon_size: 0,
			});
			renderFeaturesLinkList();
			renderPreview();
			$('#abmm-features-link-list .abmm-link-row').last().find('.abmm-link-label').trigger('focus').select();
		});

		$('#abmm-features-link-list').on('click', '.abmm-remove-link', function () {
			var item = getMenu().items[state.editingItemIndex], id = $(this).closest('.abmm-link-row').data('id');
			var index = (item.links || []).findIndex(function (link) { return link.id === id; }); if (index < 0) return;
			var removed = item.links.splice(index, 1)[0]; renderFeaturesLinkList(); renderPreview();
			focusAfterRemove($('#abmm-features-link-list .abmm-link-row'), index, '.abmm-remove-link', $('.abmm-add-feature-link'));
			setUndoStatus(__('Feature link removed.', 'ashbi-mega-menu'), function () { item.links.splice(index, 0, removed); renderFeaturesLinkList(); renderPreview(); setStatus(__('Feature link restored.', 'ashbi-mega-menu'), false); });
		});

		$('#abmm-features-link-list').on('input change', '.abmm-link-label, .abmm-link-description, .abmm-link-url, .abmm-link-target, .abmm-link-rel, .abmm-link-class, .abmm-link-no-link', function () {
			var item = getMenu().items[state.editingItemIndex];
			var $row = $(this).closest('.abmm-link-row');
			var id = $row.data('id');
			var link = (item.links || []).find(function (l) {
				return l.id === id;
			});
			if (!link) return;
			link.label = $row.find('.abmm-link-label').val();
			link.description = $row.find('.abmm-link-description').val() || '';
			link.url = $row.find('.abmm-link-url').val();
			readLinkOptions($row, link);
			relabelLinkRow($row, link);
			renderPreview();
		});

		$('#abmm-features-link-list').on('click', '.abmm-pick-link-icon', function () {
			var idx = $(this).closest('.abmm-link-row').index();
			openIconPicker({ type: 'feature-link', linkIndex: idx });
		});

		$('.abmm-add-category').on('click', function () {
			var item = getMenu().items[state.editingItemIndex];
			if (!item) return;
			if (!item.categories) item.categories = [];
			item.categories.push({
				id: uid(),
				title: __('New category', 'ashbi-mega-menu'),
				description: '',
				icon: 'grid',
				icon_url: '',
				icon_color: '',
				icon_size: 0,
				panel_title: __('Overview', 'ashbi-mega-menu'),
				panel_url: '',
				groups: [
					{
						id: uid(),
						title: __('Column 1', 'ashbi-mega-menu'),
						url: '',
						links: [],
					},
				],
				links: [],
			});
			renderCatList();
			selectCategory(item.categories.length - 1);
			renderPreview();
		});

		$('#abmm-cat-list').on('click', '.abmm-cat-row', function (e) {
			if ($(e.target).closest('.abmm-row-actions, .abmm-pick-icon, .abmm-select-category').length) return;
			if ($(this).hasClass('is-selected')) return;
			selectCategory($(this).index());
		});

		$('#abmm-cat-list').on('click', '.abmm-remove-cat', function (e) {
			e.stopPropagation(); var item = getMenu().items[state.editingItemIndex], idx = $(this).closest('.abmm-cat-row').index();
			if (!item || !item.categories || !item.categories[idx]) return;
			var removed = item.categories.splice(idx, 1)[0]; state.editingCatIndex = -1; renderCatList(); showCatPlaceholder(); renderPreview();
			focusAfterRemove($('#abmm-cat-list .abmm-cat-row'), idx, '.abmm-remove-cat', $('.abmm-add-category'));
			setUndoStatus(__('Category removed.', 'ashbi-mega-menu'), function () { item.categories.splice(idx, 0, removed); renderCatList(); renderCatDetail(); renderPreview(); setStatus(__('Category restored.', 'ashbi-mega-menu'), false); });
		});

		$('#abmm-cat-list').on('click', '.abmm-pick-icon', function (e) {
			e.stopPropagation();
			var idx = $(this).closest('.abmm-cat-row').index();
			openIconPicker({ type: 'cat', catIndex: idx });
		});

		$('#abmm-cat-list').on('input change', '.abmm-cat-title, .abmm-cat-desc', function () {
			var item = getMenu().items[state.editingItemIndex];
			var idx = $(this).closest('.abmm-cat-row').index();
			var cat = item.categories[idx];
			if (!cat) return;
			cat.title = $(this).closest('.abmm-cat-row').find('.abmm-cat-title').val();
			cat.description = $(this).closest('.abmm-cat-row').find('.abmm-cat-desc').val();
			var catName = cat.title || String(idx + 1);
			relabelRowControls($(this).closest('.abmm-cat-row'), '.abmm-cat-row', sprintf(__('category %s', 'ashbi-mega-menu'), catName), {
				/* translators: %s: category or link name. */
				'.abmm-pick-icon': sprintf(__('Choose an icon for %s', 'ashbi-mega-menu'), catName),
				/* translators: %s: category name. */
				'.abmm-remove-cat': sprintf(__('Remove category %s', 'ashbi-mega-menu'), catName),
				/* translators: %s: category name. */
				'.abmm-select-category': sprintf(__('Edit category %s', 'ashbi-mega-menu'), catName),
			});
			if (idx === state.editingCatIndex) {
				$('#abmm-cat-detail .abmm-cat-detail__title').text(cat.title || __('Untitled category', 'ashbi-mega-menu'));
			}
			renderPreview();
		});

	}

	function resetIconStyle(target) {
		if (!target) return;
		target.icon_color = '';
		target.icon_hover_color = '';
		target.icon_active_color = '';
		target.icon_size = 0;
		target.icon_background = '';
		target.icon_border_color = '';
		target.icon_radius = '';
	}

	function applyIconAdvancedField(target, $field) {
		if (!target) return;
		var key = $field.data('icon-field');
		if (!key) return;
		if (key === 'icon_radius') {
			target[key] = $field.val() === '' ? '' : (parseInt($field.val(), 10) || 0);
		} else {
			target[key] = $field.val() || '';
		}
	}

	// Per-item icon style lives in the icon picker, next to the icon it styles.
	function iconAppearanceHtml(style) {
		style = style || {};
		var settings = (getMenu() && getMenu().settings) || {};
		function colorField(key, label, fallback) {
			return '<label class="abmm-icon-appearance__field"><span>' + esc(label) + '</span>' +
				'<input type="color" class="abmm-icon-advanced-field" data-icon-field="' + key + '" value="' +
				esc(style[key] || settings[key] || fallback) + '" /></label>';
		}
		return (
			colorField('icon_color', __('Color', 'ashbi-mega-menu'), '#2271b1') +
			colorField('icon_hover_color', __('Hover', 'ashbi-mega-menu'), '#1a73e8') +
			colorField('icon_active_color', __('Active', 'ashbi-mega-menu'), '#1a73e8') +
			colorField('icon_background', __('Background', 'ashbi-mega-menu'), '#ffffff') +
			colorField('icon_border_color', __('Border', 'ashbi-mega-menu'), '#ffffff') +
			'<label class="abmm-icon-appearance__field"><span>' + esc(__('Size (px)', 'ashbi-mega-menu')) + '</span>' +
			'<input type="number" min="12" max="64" class="abmm-icon-advanced-field" data-icon-field="icon_size" value="' +
			esc(style.icon_size || '') + '" placeholder="' + esc(__('Inherit', 'ashbi-mega-menu')) + '" /></label>' +
			'<label class="abmm-icon-appearance__field"><span>' + esc(__('Radius (px)', 'ashbi-mega-menu')) + '</span>' +
			'<input type="number" min="0" max="24" class="abmm-icon-advanced-field" data-icon-field="icon_radius" value="' +
			esc(style.icon_radius === '' || style.icon_radius == null ? '' : style.icon_radius) +
			'" placeholder="' + esc(__('Inherit', 'ashbi-mega-menu')) + '" /></label>'
		);
	}

	function iconTargetObject(t) {
		var item = getMenu() && getMenu().items[state.editingItemIndex];
		if (!t || !item) return null;
		if (t.type === 'cat') return (item.categories || [])[t.catIndex] || null;
		if (t.type === 'feature-link') return (item.links || [])[t.linkIndex] || null;
		if (t.type === 'link') {
			var c = (item.categories || [])[t.catIndex];
			return (c && c.links && c.links[t.linkIndex]) || null;
		}
		if (t.type === 'group-link') {
			var gc = (item.categories || [])[t.catIndex];
			var group = gc && (gc.groups || []).find(function (g) { return g.id === t.groupId; });
			return (group && (group.links || []).find(function (l) { return l.id === t.linkId; })) || null;
		}
		return null;
	}

	function iconTargetButton(t) {
		if (!t) return $();
		if (t.type === 'cat') return $('#abmm-cat-list > .abmm-cat-row').eq(t.catIndex).find('.abmm-pick-icon');
		if (t.type === 'feature-link') return $('#abmm-features-link-list > .abmm-link-row').eq(t.linkIndex).find('.abmm-pick-link-icon');
		if (t.type === 'group-link') {
			return $('#abmm-group-list .abmm-link-row').filter(function () { return $(this).data('id') === t.linkId; }).find('.abmm-pick-link-icon');
		}
		return $();
	}

	// Redraw only the icon tile, so the picker's opener keeps its place and focus.
	function refreshIconTile(t) {
		var target = iconTargetObject(t);
		var $button = iconTargetButton(t);
		if (!target || !$button.length) return false;
		$button.html(iconMarkup(target.icon, target.icon_url, '', target.icon_color, target.icon_size, target));
		return true;
	}

	function iconStyleInUse(target) {
		if (!target) return false;
		var hasColor = ['icon_color', 'icon_hover_color', 'icon_active_color', 'icon_background', 'icon_border_color'].some(function (key) {
			return !!target[key];
		});
		return hasColor || Number(target.icon_size) > 0 || (target.icon_radius !== '' && target.icon_radius !== null && typeof target.icon_radius !== 'undefined');
	}

	// The per-item icon style stays behind "More options" unless this item already uses it.
	function renderIconAppearance() {
		var target = iconTargetObject(state.iconTarget);
		$('#abmm-icon-appearance').prop('hidden', !target);
		if (iconStyleInUse(target)) $('#abmm-icon-appearance').prop('open', true);
		$('#abmm-icon-appearance-fields').html(target ? iconAppearanceHtml(target) : '');
	}

	function showCatPlaceholder() {
		$('#abmm-cat-detail').html(
			'<p class="abmm-placeholder">' +
				esc(__('Select a category on the left to edit its links.', 'ashbi-mega-menu')) +
				'</p>'
		);
	}

	// A row's move, duplicate and remove controls sit in one small menu. The caller
	// closes it with </span></span>: the panel, then the menu.
	function rowMenuOpenHtml(subject) {
		var id = 'abmm-row-menu-' + (++popoverSeq);
		/* translators: %s: name of a menu item, category, column or link. */
		var label = sprintf(__('Actions for %s', 'ashbi-mega-menu'), subject);
		return '<span class="abmm-row-actions abmm-row-menu abmm-popover">' +
			'<button type="button" class="abmm-row-menu__toggle abmm-popover__toggle" aria-expanded="false" aria-controls="' + id + '" aria-label="' + esc(label) + '" title="' + esc(__('Actions', 'ashbi-mega-menu')) + '">' +
			'<span class="dashicons dashicons-ellipsis" aria-hidden="true"></span></button>' +
			'<span class="abmm-row-menu__panel abmm-popover__panel" id="' + id + '" role="group" aria-label="' + esc(label) + '" hidden>';
	}

	function reorderControlsHtml(label, index, length) {
		return '<span class="abmm-reorder-controls" role="group" aria-label="' + esc((S.positionControls || '%s position controls').replace('%s', label)) + '">' +
			'<button type="button" class="button-link abmm-move-item abmm-move-up" aria-label="' + esc((S.moveUpLabel || 'Move %s up').replace('%s', label)) + '" title="' + esc(S.moveUp || 'Move up') + '"' +
			(index === 0 ? ' disabled' : '') + '>' + iconButtonContent('arrow-up-alt2', S.moveUp || 'Move up') + '</button>' +
			'<button type="button" class="button-link abmm-move-item abmm-move-down" aria-label="' + esc((S.moveDownLabel || 'Move %s down').replace('%s', label)) + '" title="' + esc(S.moveDown || 'Move down') + '"' +
			(index === length - 1 ? ' disabled' : '') + '>' + iconButtonContent('arrow-down-alt2', S.moveDown || 'Move down') + '</button></span>';
	}

	// Keep a row's button names in step with its label while the user types,
	// so screen readers never announce the old name. Only this row's own
	// controls change, not those of rows nested inside it.
	function relabelRowControls($row, rowSelector, subject, labels) {
		var own = function (selector) {
			return $row.find(selector).filter(function () { return $(this).closest(rowSelector)[0] === $row[0]; }).first();
		};
		/* translators: %s: name of a menu item, category, column or link. */
		var actionsLabel = sprintf(__('Actions for %s', 'ashbi-mega-menu'), subject);
		own('.abmm-row-menu__toggle').attr('aria-label', actionsLabel);
		own('.abmm-row-menu__panel').attr('aria-label', actionsLabel);
		own('.abmm-reorder-controls').attr('aria-label', (S.positionControls || '%s position controls').replace('%s', subject));
		own('.abmm-move-up').attr('aria-label', (S.moveUpLabel || 'Move %s up').replace('%s', subject));
		own('.abmm-move-down').attr('aria-label', (S.moveDownLabel || 'Move %s down').replace('%s', subject));
		Object.keys(labels || {}).forEach(function (selector) {
			own(selector).attr('aria-label', labels[selector]);
		});
	}

	// Compact icon button body; the text stays available to screen readers and tests.
	function iconButtonContent(icon, text) {
		return '<span class="dashicons dashicons-' + icon + '" aria-hidden="true"></span><span class="screen-reader-text">' + esc(text) + '</span>';
	}

	function moveCollectionItem(collection, from, direction) {
		var to = from + direction;
		if (!collection || from < 0 || to < 0 || to >= collection.length) return false;
		var moved = collection.splice(from, 1)[0];
		collection.splice(to, 0, moved);
		return true;
	}

	function announceReorder(label, position, length) {
		/* translators: 1: item name, 2: new position, 3: total number of items. */
		setStatus(sprintf(__('%1$s moved to position %2$s of %3$s.', 'ashbi-mega-menu'), label, position, length), false);
	}

	// Each menu item is a compact row that expands into a labelled form.
	// One row is open at a time; new and duplicated items open straight away.
	function navItemName(item, itemIndex) {
		return item.label || String(itemIndex + 1);
	}

	function navToggleLabel(item, itemIndex) {
		/* translators: %s: menu item name. */
		return sprintf(__('Show settings for %s', 'ashbi-mega-menu'), navItemName(item, itemIndex));
	}

	// A row summary that says something: "3 categories · 12 links" for a mega
	// menu, the path for a link.
	function megaLinkCount(item) {
		if ((item.mega_style || 'platforms') === 'features') return (item.links || []).length;
		var count = 0;
		(item.categories || []).forEach(function (cat) {
			(cat.groups || []).forEach(function (group) { count += (group.links || []).length; });
			count += (cat.links || []).length;
		});
		return count;
	}

	function linkPathText(url) {
		url = String(url || '').trim();
		// "#" is the placeholder a new link starts with: it goes nowhere yet.
		if (!url || url === '#') return '';
		var match = url.match(/^(?:https?:)?\/\/([^\/?#]+)(.*)$/i);
		if (match) {
			var host = match[1].toLowerCase();
			var own = String(window.location && window.location.host || '').toLowerCase();
			var rest = match[2] || '/';
			// Same site: the path is what matters. Elsewhere: show the domain too.
			return host === own ? rest : host.replace(/^www\./, '') + (rest === '/' ? '' : rest);
		}
		return url;
	}

	function navSummaryText(item) {
		if (item.type === 'mega') {
			var links = megaLinkCount(item);
			/* translators: %s: number of links. */
			var linksText = sprintf(_n('%s link', '%s links', links, 'ashbi-mega-menu'), links);
			if ((item.mega_style || 'platforms') === 'features') {
				return links ? linksText : __('No content yet', 'ashbi-mega-menu');
			}
			var cats = (item.categories || []).length;
			if (!cats) return __('No content yet', 'ashbi-mega-menu');
			/* translators: 1: number of categories, for example "3 categories", 2: number of links, for example "12 links". */
			return sprintf(__('%1$s · %2$s', 'ashbi-mega-menu'), /* translators: %s: number of categories. */ sprintf(_n('%s category', '%s categories', cats, 'ashbi-mega-menu'), cats), linksText);
		}
		return linkPathText(item.url) || (item.no_link === true ? __('No link', 'ashbi-mega-menu') : __('No link yet', 'ashbi-mega-menu'));
	}

	function setNavRowExpanded($row, expanded) {
		$row.toggleClass('is-expanded', expanded);
		$row.find('.abmm-nav-item-row__toggle').attr('aria-expanded', expanded ? 'true' : 'false');
		$row.find('.abmm-nav-item-row__fields').prop('hidden', !expanded);
	}

	function expandNavRow($row, expanded) {
		var id = $row.data('id');
		if (expanded) {
			state.expandedNavId = id;
			$row.siblings('.abmm-nav-item-row').each(function () { setNavRowExpanded($(this), false); });
		} else if (state.expandedNavId === id) {
			state.expandedNavId = '';
		}
		setNavRowExpanded($row, expanded);
	}

	function navUrlFieldHtml(item, urlId) {
		return wpLinkFieldHtml(item.url || '', 'abmm-nav-url', '.abmm-nav-label', false, item).replace('<input type="text" class="', '<input type="text" id="' + urlId + '" class="');
	}

	// A dropdown can have a page of its own. Few do, so it sits behind "More options",
	// open when it holds a value: it marks the item as current and is the no-script link.
	function dropdownPageHtml(item, urlId) {
		var url = String(item.url || '').trim();
		var inUse = (url !== '' && url !== '#') || linkHasOptions(item);
		return (
			'<details class="abmm-more-options abmm-nav-item-row__more"' + (inUse ? ' open' : '') + '>' +
			'<summary>' + esc(__('More options', 'ashbi-mega-menu')) + '</summary>' +
			'<div class="abmm-more-options__fields"><div class="abmm-nav-field">' +
			'<label for="' + urlId + '">' + esc(__('Page for this dropdown', 'ashbi-mega-menu')) + '</label>' +
			navUrlFieldHtml(item, urlId) +
			'<p class="description">' + esc(__('Optional. This item shows as the current page there. People whose browser has scripts turned off get a link to it.', 'ashbi-mega-menu')) + '</p>' +
			'</div></div></details>'
		);
	}

	function renderNavItems() {
		var $list = $('#abmm-nav-items').empty();
		var items = getMenu().items;
		if (typeof state.expandedNavId === 'undefined') {
			// Open the first item on load so its fields are one click away.
			state.expandedNavId = items.length ? items[0].id : '';
		}
		items.forEach(function (item, itemIndex) {
			var isMega = item.type === 'mega';
			var expanded = item.id === state.expandedNavId;
			var fieldsId = 'abmm-nav-fields-' + itemIndex;
			var labelId = 'abmm-nav-label-' + itemIndex;
			var typeId = 'abmm-nav-type-' + itemIndex;
			var urlId = 'abmm-nav-url-' + itemIndex;
			var name = navItemName(item, itemIndex);
			var $row = $(
				'<li class="abmm-nav-item-row ' + (isMega ? 'is-mega' : 'is-link') + (expanded ? ' is-expanded' : '') + '" data-id="' + esc(item.id) + '">' +
				'<div class="abmm-nav-item-row__head">' +
				'<span class="abmm-drag-handle" title="' + esc(S.dragHint) + '" aria-hidden="true"><span class="dashicons dashicons-menu"></span></span>' +
				'<span class="abmm-nav-item-row__summary">' +
				'<span class="abmm-nav-item-row__title">' + esc(item.label || __('Untitled item', 'ashbi-mega-menu')) + '</span>' +
				'<span class="abmm-nav-item-row__sub">' +
				'<span class="abmm-nav-type-chip">' + esc(isMega ? __('Dropdown', 'ashbi-mega-menu') : __('Link', 'ashbi-mega-menu')) + '</span>' +
				(isMega
					? '<span class="abmm-mega-style-badge">' + esc(navSummaryText(item)) + '</span>'
					: '<span class="abmm-nav-item-row__url' + (hasNoLinkOnPurpose(item) ? ' is-no-link' : '') + '">' + esc(navSummaryText(item)) + '</span>') +
				'</span>' +
				'</span>' +
				/* translators: %s: menu item name. */
				rowMenuOpenHtml(sprintf(__('navigation item %s', 'ashbi-mega-menu'), name)) +
				/* translators: %s: menu item name. */
				reorderControlsHtml(sprintf(__('navigation item %s', 'ashbi-mega-menu'), name), itemIndex, items.length) +
				'<button type="button" class="button-link abmm-duplicate-nav" aria-label="' + /* translators: %s: menu item name. */ esc(sprintf(__('Duplicate navigation item %s', 'ashbi-mega-menu'), name)) + '" title="' + esc(__('Duplicate', 'ashbi-mega-menu')) + '">' + iconButtonContent('admin-page', __('Duplicate', 'ashbi-mega-menu')) + '</button>' +
				'<button type="button" class="button-link-delete abmm-remove-nav" aria-label="' + /* translators: %s: menu item name. */ esc(sprintf(__('Remove navigation item %s', 'ashbi-mega-menu'), name)) + '" title="' + esc(__('Remove navigation item', 'ashbi-mega-menu')) + '">' + iconButtonContent('trash', __('Remove', 'ashbi-mega-menu')) + '</button>' +
				'</span></span>' +
				'<button type="button" class="button-link abmm-nav-item-row__toggle" aria-expanded="' + (expanded ? 'true' : 'false') + '" aria-controls="' + fieldsId + '" aria-label="' + esc(navToggleLabel(item, itemIndex)) + '" title="' + esc(__('Show or hide settings', 'ashbi-mega-menu')) + '">' +
				'<span class="dashicons dashicons-arrow-down-alt2" aria-hidden="true"></span></button>' +
				'</div>' +
				'<div class="abmm-nav-item-row__fields" id="' + fieldsId + '"' + (expanded ? '' : ' hidden') + '>' +
				'<div class="abmm-nav-field">' +
				'<label for="' + labelId + '">' + esc(__('Label', 'ashbi-mega-menu')) + '</label>' +
				'<input type="text" id="' + labelId + '" class="abmm-nav-label" value="' + esc(item.label) + '" placeholder="' + esc(__('Label', 'ashbi-mega-menu')) + '" />' +
				'</div>' +
				'<div class="abmm-nav-field">' +
				'<label for="' + typeId + '">' + esc(__('Type', 'ashbi-mega-menu')) + '</label>' +
				'<select id="' + typeId + '" class="abmm-nav-type">' +
				'<option value="link"' + (!isMega ? ' selected' : '') + '>' + esc(__('Link', 'ashbi-mega-menu')) + '</option>' +
				'<option value="mega"' + (isMega ? ' selected' : '') + '>' + esc(__('Dropdown', 'ashbi-mega-menu')) + '</option>' +
				'</select>' +
				'</div>' +
				(isMega
					? '<div class="abmm-nav-field abmm-nav-item-row__meta">' +
						'<span class="abmm-nav-field__label">' + esc(__('Content', 'ashbi-mega-menu')) + '</span>' +
						'<button type="button" class="button abmm-edit-mega"><span class="dashicons dashicons-edit" aria-hidden="true"></span>' + esc(__('Edit content', 'ashbi-mega-menu')) + '</button>' +
						'</div>' +
						dropdownPageHtml(item, urlId)
					: '<div class="abmm-nav-field">' +
						'<label for="' + urlId + '">' + esc(__('URL', 'ashbi-mega-menu')) + '</label>' +
						navUrlFieldHtml(item, urlId) +
						'</div>') +
				'</div>' +
				'</li>'
			);
			$list.append($row);
		});

		$list.sortable({
			handle: '.abmm-drag-handle',
			update: function () {
				var order = [];
				$list.children().each(function () {
					var id = $(this).data('id');
					var found = getMenu().items.find(function (it) {
						return it.id === id;
					});
					if (found) order.push(found);
				});
				getMenu().items = order;
				renderPreview();
			},
		});
	}

	function openMegaEditor(index, opener) {
		state.editingItemIndex = index;
		state.megaEditorOpener = opener || document.activeElement;
		var item = getMenu().items[index];
		// Filling in editor defaults is not an edit: keep a clean menu clean.
		var wasClean = state.trackingChanges && !hasUnsavedChanges();
		if (!item.mega_style) item.mega_style = 'platforms';
		if (!item.columns) item.columns = item.mega_style === 'features' ? 2 : 3;
		if (!item.categories) item.categories = [];
		if (!item.links) item.links = [];
		(item.categories || []).forEach(ensureCategoryGroups);
		if (wasClean) {
			state.savedSnapshot = JSON.stringify(getMenu());
			markDirtyState();
		}
		$('#abmm-mega-editor-title').text(item.label || __('Untitled item', 'ashbi-mega-menu'));
		$('#abmm-mega-editor').prop('hidden', false);
		$('#abmm-nav-items .abmm-nav-item-row').removeClass('is-selected').eq(index).addClass('is-selected');
		$('#abmm-mega-more-options').prop('open', false);
		// A card with anything in it is never hidden behind a closed section.
		var card = featuredData(item);
		$('#abmm-featured-details').prop('open', !!card && (!!card.show || !featuredIsEmpty(card)));
		syncMegaEditorUI();
		if (megaEditorIsNarrow()) {
			syncMegaEditorSheetState();
			setTimeout(function () {
				$('#abmm-mega-editor .abmm-close-mega-editor').trigger('focus');
			}, 0);
		} else {
			// Clear the sticky top bar when scrolling the editor into view.
			var $header = $('.abmm-builder-header');
			var stuck = $header.length && $header.css('position') === 'sticky';
			var clearance = 16 + (stuck ? (parseFloat($header.css('top')) || 0) + ($header.outerHeight() || 0) : 32);
			// A shorter preview keeps the open dropdown on screen above the
			// editor, so edits can be seen as they are made.
			$('.abmm-builder-wrap').addClass('is-editing-mega');
			if (previewCanvas) previewCanvas.refresh();
			var $scrollTo = $('.abmm-editor-chrome').length ? $('.abmm-editor-chrome') : $('#abmm-mega-editor');
			var scrollOffset = $scrollTo.offset();
			if (scrollOffset) $('html, body').animate({ scrollTop: scrollOffset.top - clearance }, 200);
			// The editor comes before the inspector in tab order: move focus to its
			// title so keyboard and screen-reader users land in it, without
			// scrolling the preview away. Closing returns focus to the opener.
			setTimeout(function () {
				var title = document.getElementById('abmm-mega-editor-title');
				if (title) title.focus({ preventScroll: true });
			}, 0);
		}
	}

	// "Hide the category list" only makes sense with exactly one category, so the
	// option is left out entirely rather than shown disabled. It opens "More options"
	// when it is on, so a hidden bar always has a visible reason.
	function syncCategoryBarField(item) {
		var canHideCategoryBar = (item.mega_style || 'platforms') === 'platforms' && (item.categories || []).length === 1;
		var isHidden = canHideCategoryBar && !!item.hide_category_bar;
		$('#abmm-mega-more-options').prop('hidden', !canHideCategoryBar);
		if (isHidden) $('#abmm-mega-more-options').prop('open', true);
		$('#abmm-category-bar-field').prop('hidden', !canHideCategoryBar);
		$('#abmm-hide-category-bar')
			.prop('disabled', !canHideCategoryBar)
			.prop('checked', isHidden);
	}

	function syncMegaEditorUI() {
		var item = getMenu().items[state.editingItemIndex];
		if (!item) return;
		var style = item.mega_style || 'platforms';

		$('.abmm-mega-style-card').removeClass('is-active');
		$('.abmm-mega-style-card[data-style="' + style + '"]').addClass('is-active');
		$('#abmm-mega-item-columns').val(String(item.columns || (style === 'features' ? 2 : 3)));
		syncCategoryBarField(item);
		syncFeaturedEditor(item);

		if (style === 'features') {
			$('#abmm-editor-platforms').prop('hidden', true);
			$('#abmm-editor-features').prop('hidden', false);
			renderFeaturesLinkList();
		} else {
			$('#abmm-editor-platforms').prop('hidden', false);
			$('#abmm-editor-features').prop('hidden', true);
			renderCatList();
			if (item.categories.length) {
				var catIdx = state.editingCatIndex;
				if (catIdx < 0 || catIdx >= item.categories.length) {
					catIdx = 0;
				}
				selectCategory(catIdx);
			} else {
				state.editingCatIndex = -1;
				showCatPlaceholder();
			}
		}
	}

	/* ---------- Featured card ---------- */
	var FEATURED_KEYS = ['title', 'text', 'label', 'url', 'image_url'];

	function featuredData(item) {
		var f = item && item.featured;
		return f && typeof f === 'object' && !Array.isArray(f) ? f : null;
	}

	function featuredIsEmpty(f) {
		return !f || FEATURED_KEYS.every(function (key) { return String(f[key] || '').trim() === ''; });
	}

	// An item without a card keeps no `featured` key, so older menus and
	// untouched items save exactly as before.
	function updateFeatured(item, changes) {
		var f = featuredData(item) || { show: false, title: '', text: '', label: '', url: '', image_url: '' };
		Object.keys(changes).forEach(function (key) { f[key] = changes[key]; });
		f.show = !!f.show;
		if (!f.show && featuredIsEmpty(f)) delete item.featured;
		else item.featured = f;
	}

	function syncFeaturedMedia(url) {
		url = String(url || '').trim();
		var $media = $('#abmm-featured-media');
		var $thumb = $media.find('.abmm-featured-media__thumb').empty().removeClass('has-image is-broken');
		if (url) {
			$('<img alt="" />').attr('src', url).on('error', function () {
				$thumb.addClass('is-broken').empty().append('<span class="dashicons dashicons-warning"></span>');
				$thumb.attr('title', __('This image could not be loaded.', 'ashbi-mega-menu'));
			}).appendTo($thumb);
			$thumb.addClass('has-image').removeAttr('title');
		} else {
			$thumb.removeAttr('title').append('<span class="dashicons dashicons-format-image"></span>');
		}
		$media.find('.abmm-featured-choose-image').text(url ? __('Replace image', 'ashbi-mega-menu') : __('Choose image', 'ashbi-mega-menu'));
		$media.find('.abmm-featured-remove-image').prop('hidden', !url);
	}

	function syncFeaturedEditor(item) {
		var f = featuredData(item) || {};
		var show = !!f.show;
		$('#abmm-featured-show').prop('checked', show).attr('aria-checked', show ? 'true' : 'false');
		$('#abmm-featured-fields').prop('hidden', !show);
		$('#abmm-featured-editor').toggleClass('is-on', show);
		$('#abmm-featured-editor .abmm-featured-input').each(function () {
			$(this).val(f[$(this).data('featured-key')] || '');
		});
		syncFeaturedMedia(f.image_url);
	}

	function initFeaturedEditor() {
		$('#abmm-featured-show').on('change', function () {
			var item = getMenu().items[state.editingItemIndex];
			if (!item) return;
			var on = $(this).is(':checked');
			updateFeatured(item, { show: on });
			syncFeaturedEditor(item);
			renderPreview();
			if (on) setTimeout(function () { $('#abmm-featured-title').trigger('focus'); }, 0);
		});
		$('#abmm-featured-editor').on('input change', '.abmm-featured-input', function () {
			var item = getMenu().items[state.editingItemIndex];
			if (!item) return;
			var key = String($(this).data('featured-key'));
			var change = {};
			change[key] = String($(this).val() || '');
			updateFeatured(item, change);
			if (key === 'image_url') syncFeaturedMedia(change[key]);
			renderPreview();
		});
		$('#abmm-featured-editor').on('click', '.abmm-featured-choose-image', function () {
			var opener = this;
			if (!window.wp || typeof window.wp.media !== 'function') {
				setStatus(__('The media library is not available. Paste an image URL instead.', 'ashbi-mega-menu'), true);
				$('#abmm-featured-image').trigger('focus');
				return;
			}
			var frame = window.wp.media({
				title: __('Choose a featured image', 'ashbi-mega-menu'),
				button: { text: __('Use image', 'ashbi-mega-menu') },
				library: { type: 'image' },
				multiple: false,
			});
			frame.on('select', function () {
				var att = frame.state().get('selection').first().toJSON();
				var url = (att.sizes && att.sizes.large && att.sizes.large.url) || att.url || '';
				$('#abmm-featured-image').val(url).trigger('change');
			});
			frame.on('close', function () { setTimeout(function () { $(opener).trigger('focus'); }, 0); });
			frame.open();
		});
		$('.abmm-choose-logo').on('click', function () {
			var opener = this;
			var $target = $($(this).attr('data-abmm-target'));
			if (!window.wp || typeof window.wp.media !== 'function') {
				setStatus(__('The media library is not available. Paste an image URL instead.', 'ashbi-mega-menu'), true);
				$target.trigger('focus');
				return;
			}
			var frame = window.wp.media({
				title: __('Choose a logo', 'ashbi-mega-menu'),
				button: { text: __('Use image', 'ashbi-mega-menu') },
				library: { type: 'image' },
				multiple: false,
			});
			frame.on('select', function () {
				var att = frame.state().get('selection').first().toJSON();
				$target.val(att.url || '').trigger('change');
				if (att.alt && !$('#abmm-brand-alt').val()) $('#abmm-brand-alt').val(att.alt).trigger('change');
			});
			frame.on('close', function () { setTimeout(function () { $(opener).trigger('focus'); }, 0); });
			frame.open();
		});
		$('#abmm-featured-editor').on('click', '.abmm-featured-remove-image', function () {
			$('#abmm-featured-image').val('').trigger('change');
			$('#abmm-featured-editor .abmm-featured-choose-image').trigger('focus');
		});
	}

	// Same markup as the front end: a card after the link columns.
	function featuredPreviewMarkup(item) {
		var f = featuredData(item);
		var title = String((f && f.title) || '').trim();
		if (!f || !f.show || !title) return '';
		var image = String(f.image_url || '').trim();
		var text = String(f.text || '').trim();
		var url = String(f.url || '').trim();
		var hasLink = url !== '' && url !== '#';
		var label = String(f.label || '').trim() || (hasLink ? __('Learn more', 'ashbi-mega-menu') : '');
		var content =
			(image ? '<span class="abmm-mega__featured-media"><img src="' + esc(image) + '" alt="" loading="lazy" decoding="async" /></span>' : '') +
			'<span class="abmm-mega__featured-body">' +
			'<span class="abmm-mega__featured-title">' + esc(title) + '</span>' +
			(text ? '<span class="abmm-mega__featured-text">' + esc(text) + '</span>' : '') +
			(hasLink
				? '<span class="abmm-mega__featured-link">' + esc(label) + '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8h9.5M8.5 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
				: '') +
			'</span>';
		return hasLink
			? '<a class="abmm-mega__featured" href="' + esc(url) + '">' + content + '</a>'
			: '<div class="abmm-mega__featured">' + content + '</div>';
	}

	function renderFeaturesLinkList() {
		var item = getMenu().items[state.editingItemIndex];
		var $list = $('#abmm-features-link-list').empty();
		if (!item) return;

		(item.links || []).forEach(function (link, index) {
			$list.append(linkRowHtml(link, index, item.links.length, true));
		});

		$list.sortable({
			handle: '.abmm-drag-handle',
			update: function () {
				var order = [];
				$list.children().each(function () {
					var id = $(this).data('id');
					var found = item.links.find(function (l) {
						return l.id === id;
					});
					if (found) order.push(found);
				});
				item.links = order;
				renderPreview();
			},
		});
	}

	function closeMegaEditor() {
		state.editingItemIndex = -1;
		$('#abmm-nav-items .abmm-nav-item-row').removeClass('is-selected');
		state.editingCatIndex = -1;
		var $editor = $('#abmm-mega-editor');
		var wasSheet = $editor.attr('role') === 'dialog';
		$editor.prop('hidden', true).removeAttr('role aria-modal aria-labelledby');
		if ($('.abmm-builder-wrap').hasClass('is-editing-mega')) {
			$('.abmm-builder-wrap').removeClass('is-editing-mega');
			if (previewCanvas) previewCanvas.refresh();
		}
		if (wasSheet) {
			setMegaEditorBackgroundInert(false);
			if (!$('#abmm-builder-sidebar').hasClass('is-open')) {
				$('#abmm-builder-panel-backdrop').prop('hidden', true).attr('aria-hidden', 'true');
			}
			updateBuilderSheetBodyLock();
		}
		// Capture the opener: it is cleared below, before the timeout runs.
		var opener = state.megaEditorOpener;
		if (opener && document.documentElement.contains(opener)) {
			setTimeout(function () { $(opener).trigger('focus'); }, 0);
		}
		state.megaEditorOpener = null;
	}

	function renderCatList() {
		var item = getMenu().items[state.editingItemIndex];
		var $list = $('#abmm-cat-list').empty();
		if (!item) return;
		syncCategoryBarField(item);

		// A flat list: icon, name and description, with row actions on the right.
		(item.categories || []).forEach(function (cat, i) {
			var iconHtml = iconMarkup(cat.icon, cat.icon_url, '', cat.icon_color, cat.icon_size, cat);
			var catName = cat.title || String(i + 1);
			var $row = $(
				'<li class="abmm-cat-row' + (i === state.editingCatIndex ? ' is-selected' : '') + '" data-id="' + esc(cat.id) + '">' +
				'<div class="abmm-cat-row__head">' +
				'<span class="abmm-drag-handle" title="' + esc(S.dragHint) + '" aria-hidden="true"><span class="dashicons dashicons-menu"></span></span>' +
				'<button type="button" class="abmm-pick-icon" title="' + esc(__('Icon and icon style', 'ashbi-mega-menu')) + '" aria-label="' + /* translators: %s: category or link name. */ esc(sprintf(__('Choose an icon for %s', 'ashbi-mega-menu'), catName)) + '">' + iconHtml + '</button>' +
				'<div class="abmm-cat-row__fields">' +
				'<input type="text" class="abmm-cat-title" aria-label="' + /* translators: %s: category number. */ esc(sprintf(__('Category %s title', 'ashbi-mega-menu'), i + 1)) + '" value="' + esc(cat.title) + '" placeholder="' + esc(S.categoryTitle) + '" />' +
				'<input type="text" class="abmm-cat-desc" aria-label="' + /* translators: %s: category number. */ esc(sprintf(__('Category %s description', 'ashbi-mega-menu'), i + 1)) + '" value="' + esc(cat.description) + '" placeholder="' + esc(S.categoryDesc) + '" />' +
				'</div>' +
				/* translators: %s: category name. */
				rowMenuOpenHtml(sprintf(__('category %s', 'ashbi-mega-menu'), catName)) +
				/* translators: %s: category name. */
				reorderControlsHtml(sprintf(__('category %s', 'ashbi-mega-menu'), catName), i, item.categories.length) +
				'<button type="button" class="button-link-delete abmm-remove-cat" aria-label="' + /* translators: %s: category name. */ esc(sprintf(__('Remove category %s', 'ashbi-mega-menu'), catName)) + '" title="' + esc(__('Remove category', 'ashbi-mega-menu')) + '">' + iconButtonContent('trash', __('Remove', 'ashbi-mega-menu')) + '</button>' +
				'</span></span>' +
				'<button type="button" class="button-link abmm-select-category" aria-pressed="' + (i === state.editingCatIndex ? 'true' : 'false') + '" aria-label="' + /* translators: %s: category name. */ esc(sprintf(__('Edit category %s', 'ashbi-mega-menu'), catName)) + '" title="' + esc(__('Edit links', 'ashbi-mega-menu')) + '">' + iconButtonContent('arrow-right-alt2', __('Edit', 'ashbi-mega-menu')) + '</button>' +
				'</div>' +
				'</li>'
			);
			$list.append($row);
		});

		$list.sortable({
			handle: '.abmm-drag-handle',
			update: function () {
				var order = [];
				$list.children().each(function () {
					var id = $(this).data('id');
					var found = item.categories.find(function (c) {
						return c.id === id;
					});
					if (found) order.push(found);
				});
				item.categories = order;
				renderPreview();
			},
		});
	}

	function selectCategory(index) {
		state.editingCatIndex = index;
		$('#abmm-cat-list .abmm-cat-row').removeClass('is-selected').eq(index).addClass('is-selected');
		$('#abmm-cat-list .abmm-select-category').attr('aria-pressed', 'false').eq(index).attr('aria-pressed', 'true');
		renderCatDetail();
	}

	function ensureCategoryGroups(cat) {
		if (!cat) return;
		if (!Array.isArray(cat.groups)) cat.groups = [];
		if (cat.groups.length) return;
		if (Array.isArray(cat.links) && cat.links.length) {
			cat.groups.push({
				id: uid(),
				title: '',
				url: '',
				links: cat.links.slice(),
			});
			cat.links = [];
			return;
		}
		cat.groups.push({
			id: uid(),
			title: __('Column 1', 'ashbi-mega-menu'),
			url: '',
			links: [],
		});
	}

	function renderCatDetail() {
		var item = getMenu().items[state.editingItemIndex];
		var cat = item && item.categories[state.editingCatIndex];
		var $detail = $('#abmm-cat-detail');
		if (!cat) {
			showCatPlaceholder();
			return;
		}

		ensureCategoryGroups(cat);

		var panelTitleId = 'abmm-panel-title-' + state.editingCatIndex;
		var html =
			'<div class="abmm-cat-detail-inner">' +
			'<div class="abmm-cat-detail__head">' +
			'<p class="abmm-cat-detail__eyebrow">' + esc(__('Category', 'ashbi-mega-menu')) + '</p>' +
			'<h3 class="abmm-cat-detail__title">' + esc(cat.title || __('Untitled category', 'ashbi-mega-menu')) + '</h3>' +
			'</div>' +
			'<div class="abmm-cat-detail__heading">' +
			'<label class="abmm-cat-detail__label" for="' + panelTitleId + '">' + esc(S.panelTitle) + '</label>' +
			'<div class="abmm-cat-detail__heading-row">' +
			'<input type="text" id="' + panelTitleId + '" class="abmm-panel-title" aria-describedby="' + panelTitleId + '-help" placeholder="' + esc(S.panelTitleHint || '') + '" value="' +
			esc(cat.panel_title || '') +
			'" />' +
			headingLinkPopoverHtml('abmm-panel-link-options', 'abmm-panel-url', '.abmm-panel-title', cat.panel_link || {}, cat.panel_url) +
			'</div>' +
			(S.panelTitleHelp ? '<p class="description abmm-cat-detail__help" id="' + panelTitleId + '-help">' + esc(S.panelTitleHelp) + '</p>' : '') +
			'</div>' +
			'<div class="abmm-col-editor-head">' +
			'<div>' +
			'<h3>' + esc(__('Columns', 'ashbi-mega-menu')) + '</h3>' +
			'<p class="description">' + esc(__('Group links into columns. Drag a link to move it between columns.', 'ashbi-mega-menu')) + '</p>' +
			'</div>' +
			'<button type="button" class="button abmm-add-group"><span class="dashicons dashicons-plus-alt2" aria-hidden="true"></span>' + esc(__('Add column', 'ashbi-mega-menu')) + '</button>' +
			'</div>' +
			'<div class="abmm-group-list" id="abmm-group-list"></div>' +
			'</div>';

		// renderCatDetail() is called after every column/link mutation. Clear the
		// delegated handlers from the previous render before binding the fresh
		// category model, otherwise one click is handled once per prior render.
		$detail.off('.abmmCatDetail').html(html);

		var $groupList = $('#abmm-group-list');
		(cat.groups || []).forEach(function (group, gi) {
			$groupList.append(groupBlockHtml(group, gi, (cat.groups || []).length));
		});

		$detail.find('.abmm-panel-title').on('input', function () {
			cat.panel_title = $(this).val();
			renderPreview();
		});

		$detail.find('.abmm-panel-url').on('input change', function () {
			cat.panel_url = $(this).val();
			renderPreview();
		});

		$detail.find('.abmm-panel-link-options').on('input change', 'input', function () {
			cat.panel_link = cat.panel_link || {};
			readLinkOptions($(this).closest('.abmm-panel-link-options'), cat.panel_link);
			renderPreview();
		});

		$detail.find('.abmm-add-group').on('click', function () {
			cat.groups.push({
				id: uid(),
				/* translators: %s: column number. */
				title: sprintf(__('Column %s', 'ashbi-mega-menu'), cat.groups.length + 1),
				url: '',
				links: [],
			});
			renderCatDetail();
			renderPreview();
		});

		$detail.on('click.abmmCatDetail', '.abmm-remove-group', function () {
			if (cat.groups.length <= 1) {
				setStatus(__('Keep at least one column.', 'ashbi-mega-menu'), true);
				return;
			}
			var gid = $(this).closest('.abmm-group-block').data('id');
			var index = cat.groups.findIndex(function (g) { return g.id === gid; }); if (index < 0) return;
			var removed = cat.groups.splice(index, 1)[0]; renderCatDetail(); renderPreview();
			focusAfterRemove($('#abmm-cat-detail .abmm-group-block'), index, '.abmm-remove-group', $('#abmm-cat-detail .abmm-add-group'));
			setUndoStatus(__('Column removed.', 'ashbi-mega-menu'), function () { cat.groups.splice(index, 0, removed); renderCatDetail(); renderPreview(); setStatus(__('Column restored.', 'ashbi-mega-menu'), false); });
		});

		$detail.on('input.abmmCatDetail', '.abmm-group-title', function () {
			var gid = $(this).closest('.abmm-group-block').data('id');
			var group = cat.groups.find(function (g) {
				return g.id === gid;
			});
			if (!group) return;
			group.title = $(this).val();
			var $block = $(this).closest('.abmm-group-block');
			var groupName = group.title || String($block.index() + 1);
			relabelRowControls($block, '.abmm-group-block', sprintf(__('column %s', 'ashbi-mega-menu'), groupName), {
				/* translators: %s: column name. */
				'.abmm-remove-group': sprintf(__('Remove column %s', 'ashbi-mega-menu'), groupName),
			});
			renderPreview();
		});

		$detail.on('input.abmmCatDetail change.abmmCatDetail', '.abmm-group-url', function () {
			var gid = $(this).closest('.abmm-group-block').data('id');
			var group = cat.groups.find(function (g) {
				return g.id === gid;
			});
			if (!group) return;
			group.url = $(this).val();
			renderPreview();
		});

		$detail.on('input.abmmCatDetail change.abmmCatDetail', '.abmm-group-heading-options input', function () {
			var $wrap = $(this).closest('.abmm-group-heading-options');
			var gid = $wrap.closest('.abmm-group-block').data('id');
			var group = cat.groups.find(function (g) {
				return g.id === gid;
			});
			if (!group) return;
			readLinkOptions($wrap, group);
			renderPreview();
		});

		$detail.on('click.abmmCatDetail', '.abmm-add-group-link', function () {
			var gid = $(this).closest('.abmm-group-block').data('id');
			var group = cat.groups.find(function (g) {
				return g.id === gid;
			});
			if (!group) return;
			if (!group.links) group.links = [];
			group.links.push({
				id: uid(),
				label: __('New Link', 'ashbi-mega-menu'),
				description: '',
				url: '#',
				icon: '',
				icon_url: '',
				icon_color: '',
				icon_size: 0,
			});
			renderCatDetail();
			renderPreview();
			$('#abmm-cat-detail .abmm-group-block').filter(function () { return String($(this).data('id')) === String(gid); }).find('.abmm-link-row').last().find('.abmm-link-label').trigger('focus').select();
		});

		$detail.on('click.abmmCatDetail', '.abmm-remove-link', function () {
			var $row = $(this).closest('.abmm-link-row');
			var $block = $(this).closest('.abmm-group-block');
			var gid = $block.data('id');
			var lid = $row.data('id');
			var group = cat.groups.find(function (g) {
				return g.id === gid;
			});
			if (!group) return;
			var index = (group.links || []).findIndex(function (l) { return l.id === lid; }); if (index < 0) return;
			var removed = group.links.splice(index, 1)[0]; renderCatDetail(); renderPreview();
			var $sameBlock = $('#abmm-cat-detail .abmm-group-block').filter(function () { return String($(this).data('id')) === String(gid); });
			focusAfterRemove($sameBlock.find('.abmm-link-row'), index, '.abmm-remove-link', $sameBlock.find('.abmm-add-group-link'));
			setUndoStatus(__('Link removed.', 'ashbi-mega-menu'), function () { group.links.splice(index, 0, removed); renderCatDetail(); renderPreview(); setStatus(__('Link restored.', 'ashbi-mega-menu'), false); });
		});

		$detail.on('input.abmmCatDetail change.abmmCatDetail', '.abmm-link-label, .abmm-link-description, .abmm-link-url, .abmm-link-target, .abmm-link-rel, .abmm-link-class, .abmm-link-no-link', function () {
			var $row = $(this).closest('.abmm-link-row');
			var $block = $(this).closest('.abmm-group-block');
			var gid = $block.data('id');
			var lid = $row.data('id');
			var group = cat.groups.find(function (g) {
				return g.id === gid;
			});
			if (!group) return;
			var link = (group.links || []).find(function (l) {
				return l.id === lid;
			});
			if (!link) return;
			link.label = $row.find('.abmm-link-label').val();
			link.description = $row.find('.abmm-link-description').val() || '';
			link.url = $row.find('.abmm-link-url').val();
			readLinkOptions($row, link);
			relabelLinkRow($row, link);
			renderPreview();
		});

		$detail.on('click.abmmCatDetail', '.abmm-pick-link-icon', function () {
			var $row = $(this).closest('.abmm-link-row');
			var $block = $(this).closest('.abmm-group-block');
			openIconPicker({
				type: 'group-link',
				catIndex: state.editingCatIndex,
				groupId: $block.data('id'),
				linkId: $row.data('id'),
			});
		});

		function syncGroupLinksFromDom() {
			var linksById = {};
			(cat.groups || []).forEach(function (group) {
				(group.links || []).forEach(function (link) {
					linksById[link.id] = link;
				});
			});

			$groupList.find('.abmm-group-block').each(function () {
				var $block = $(this);
				var group = cat.groups.find(function (candidate) {
					return candidate.id === $block.data('id');
				});
				if (!group) return;
				group.links = $block.find('.abmm-group-link-list > .abmm-link-row').map(function () {
					return linksById[$(this).data('id')];
				}).get().filter(Boolean);
			});
			renderPreview();
		}

		$groupList.find('.abmm-group-link-list').each(function () {
			var $list = $(this);
			$list.sortable({
				handle: '.abmm-drag-handle',
				connectWith: '#abmm-group-list .abmm-group-link-list',
				placeholder: 'abmm-link-row abmm-sortable-placeholder',
				update: syncGroupLinksFromDom,
				receive: syncGroupLinksFromDom,
			});
		});
	}

	// A column is a flat section: heading, optional heading link, then its links.
	function groupBlockHtml(group, groupIndex, groupLength) {
		var linksHtml = '';
		(group.links || []).forEach(function (link, index) {
			linksHtml += linkRowHtml(link, index, group.links.length, true);
		});
		var groupName = group.title || groupIndex + 1;

		return (
			'<div class="abmm-group-block" data-id="' +
			esc(group.id) +
			'">' +
			'<div class="abmm-group-block__head">' +
			'<input type="text" class="abmm-group-title" aria-label="' + esc(__('Column heading', 'ashbi-mega-menu')) + '" value="' +
			esc(group.title || '') +
			'" placeholder="' + esc(__('Column heading (e.g. Services)', 'ashbi-mega-menu')) + '" />' +
			headingLinkPopoverHtml('abmm-group-heading-options', 'abmm-group-url', '.abmm-group-title', group, group.url) +
			/* translators: %s: column name. */
			rowMenuOpenHtml(sprintf(__('column %s', 'ashbi-mega-menu'), groupName)) +
			/* translators: %s: column name. */
			reorderControlsHtml(sprintf(__('column %s', 'ashbi-mega-menu'), groupName), groupIndex, groupLength) +
			'<button type="button" class="button-link-delete abmm-remove-group" aria-label="' + /* translators: %s: column name. */ esc(sprintf(__('Remove column %s', 'ashbi-mega-menu'), groupName)) + '" title="' + esc(__('Remove column', 'ashbi-mega-menu')) + '">' + iconButtonContent('trash', __('Remove column', 'ashbi-mega-menu')) + '</button>' +
			'</span></span>' +
			'</div>' +
			'<ul class="abmm-sortable abmm-link-list abmm-group-link-list" data-empty="' + esc(__('No links yet. Add one, or drag a link here.', 'ashbi-mega-menu')) + '">' +
			linksHtml +
			'</ul>' +
			'<button type="button" class="button-link abmm-add-group-link"><span class="dashicons dashicons-plus-alt2" aria-hidden="true"></span>' +
			esc(S.addLink) +
			'</button>' +
			'</div>'
		);
	}

	// One line per link: icon, label (with an optional description under it),
	// a quiet URL chip, then row actions. The chip is the one button that opens
	// the link popover: URL with the WordPress link picker, and link options.
	function linkEditPopoverHtml(link) {
		link = link || {};
		var id = 'abmm-link-edit-' + (++popoverSeq);
		return (
			'<div class="abmm-link-edit abmm-popover' + (linkHasOptions(link) ? ' has-options' : '') + '">' +
			'<button type="button" class="abmm-link-edit__toggle abmm-popover__toggle" aria-expanded="false" aria-controls="' + id + '" title="' + esc(__('Edit link', 'ashbi-mega-menu')) + '">' +
			linkChipContent(link.url, link.no_link === true) +
			'</button>' +
			'<div class="abmm-link-edit__panel abmm-popover__panel" id="' + id + '" role="group" aria-label="' + esc(__('Link', 'ashbi-mega-menu')) + '" hidden>' +
			'<p class="abmm-popover__title" aria-hidden="true">' + esc(__('Link', 'ashbi-mega-menu')) + '</p>' +
			wpLinkFieldHtml(link.url || '', 'abmm-link-url', '.abmm-link-label', false) +
			'<div class="abmm-popover__divider" aria-hidden="true"></div>' +
			'<label class="abmm-popover__check"><input type="checkbox" class="abmm-link-target"' +
			(link.target === '_blank' ? ' checked' : '') +
			' /> ' + esc(__('Open in new tab', 'ashbi-mega-menu')) + '</label>' +
			linkMoreOptionsHtml(link, true) +
			'</div></div>'
		);
	}

	function linkChipContent(url, noLink) {
		var path = linkPathText(url);
		return '<span class="dashicons dashicons-admin-links" aria-hidden="true"></span>' +
			'<span class="abmm-link-edit__url' + (path ? '' : (noLink ? ' is-no-link' : ' is-empty')) + '">' + esc(path || (noLink ? __('No link', 'ashbi-mega-menu') : __('Add a link', 'ashbi-mega-menu'))) + '</span>' +
			'<span class="screen-reader-text">' + esc(__('Edit link', 'ashbi-mega-menu')) + '</span>';
	}

	function syncLinkChip($popover) {
		var url = String($popover.find('.abmm-link-url').val() || '');
		var path = linkPathText(url);
		var noLink = $popover.find('.abmm-link-no-link').is(':checked');
		$popover.find('.abmm-link-edit__url').toggleClass('is-empty', !path && !noLink).toggleClass('is-no-link', !path && noLink).text(path || (noLink ? __('No link', 'ashbi-mega-menu') : __('Add a link', 'ashbi-mega-menu')));
		$popover.find('.abmm-link-edit__toggle').attr('title', url.trim() ? url.trim() : __('Edit link', 'ashbi-mega-menu'));
		$popover.toggleClass('has-options', $popover.find('.abmm-link-target').is(':checked') ||
			String($popover.find('.abmm-link-rel').val() || '').trim() !== '' ||
			String($popover.find('.abmm-link-class').val() || '').trim() !== '' ||
			noLink);
	}

	function linkRowHtml(link, linkIndex, linkLength, withDescription) {
		var linkName = link.label || linkIndex + 1;
		return (
			'<li class="abmm-link-row' + (withDescription ? ' has-description' : '') + '" data-id="' +
			esc(link.id) +
			'">' +
			'<span class="abmm-drag-handle" title="' + esc(S.dragHint) + '" aria-hidden="true"><span class="dashicons dashicons-menu"></span></span>' +
			'<button type="button" class="abmm-pick-link-icon" title="' + esc(__('Icon and icon style', 'ashbi-mega-menu')) + '" aria-label="' +
			/* translators: %s: category or link name. */
			esc(sprintf(__('Choose an icon for %s', 'ashbi-mega-menu'), linkName)) +
			'">' +
			iconMarkup(link.icon, link.icon_url, '', link.icon_color, link.icon_size, link) +
			'</button>' +
			'<div class="abmm-link-row__text">' +
			'<input type="text" class="abmm-link-label" aria-label="' + esc(__('Link label', 'ashbi-mega-menu')) + '" value="' +
			esc(link.label) +
			'" placeholder="' +
			esc(S.linkLabel) +
			'" />' +
			(withDescription
				? '<input type="text" class="abmm-link-description" aria-label="' + esc(__('Link description', 'ashbi-mega-menu')) + '" value="' + esc(link.description || '') + '" placeholder="' + esc(__('Short description (optional)', 'ashbi-mega-menu')) + '" />'
				: '') +
			'</div>' +
			linkEditPopoverHtml(link) +
			/* translators: %s: link name. */
			rowMenuOpenHtml(sprintf(__('link %s', 'ashbi-mega-menu'), linkName)) +
			/* translators: %s: link name. */
			reorderControlsHtml(sprintf(__('link %s', 'ashbi-mega-menu'), linkName), linkIndex, linkLength) +
			'<button type="button" class="button-link-delete abmm-remove-link" aria-label="' + /* translators: %s: link name. */ esc(sprintf(__('Remove link %s', 'ashbi-mega-menu'), linkName)) + '" title="' + esc(__('Remove link', 'ashbi-mega-menu')) + '">' + iconButtonContent('trash', __('Remove link', 'ashbi-mega-menu')) + '</button>' +
			'</span></span>' +
			'</li>'
		);
	}

	function relabelLinkRow($row, link) {
		var linkName = link.label || $row.index() + 1;
		relabelRowControls($row, '.abmm-link-row', sprintf(__('link %s', 'ashbi-mega-menu'), linkName), {
			/* translators: %s: category or link name. */
			'.abmm-pick-link-icon': sprintf(__('Choose an icon for %s', 'ashbi-mega-menu'), linkName),
			/* translators: %s: link name. */
			'.abmm-remove-link': sprintf(__('Remove link %s', 'ashbi-mega-menu'), linkName),
		});
	}

	/* ---------- Preview ---------- */
	function previewLinkAttrs(link, baseClass) {
		link = link || {};
		var classes = (baseClass || '') + (link.class ? ' ' + link.class : '');
		var attrs = 'class="' + esc(classes.trim()) + '"';
		if (link.target === '_blank') attrs += ' target="_blank"';
		if (link.rel) attrs += ' rel="' + esc(link.rel) + '"';
		return attrs;
	}

	function previewLinkMarkup(link, baseClass, content, alwaysAnchor) {
		link = link || {};
		var hasUrl = String(link.url || '').trim() !== '';
		if (!hasUrl && !alwaysAnchor) {
			return '<span class="' + esc((baseClass + ' is-disabled').trim()) + '" aria-disabled="true">' + content + '</span>';
		}
		return '<a ' + previewLinkAttrs(link, baseClass) + ' href="' + esc(link.url || '#') + '">' + content + '</a>';
	}

	// The preview renders at a real screen width on a pan-and-zoom canvas, so a
	// desktop menu is not squeezed into the space between the sidebars.
	// 1100px keeps the desktop layout (above the 900px mobile breakpoint).
	// Phone and tablet frames have a fixed screen height, like a real device.
	// A Classic menu's desktop frame starts at its height and grows to hold an
	// open panel, up to a limit so a panel sized from the frame's height can't
	// keep growing it.
	var PREVIEW_WIDTHS = { desktop: 1100, tablet: 820, mobile: 390 };
	// The desktop frame starts short, so the canvas hugs the menu bar. It grows when a dropdown opens.
	var PREVIEW_SCREEN_HEIGHTS = { desktop: 400, tablet: 1040, mobile: 720 };
	var PREVIEW_DESKTOP_MAX_HEIGHT = 1600;
	var previewCanvas = null;

	function previewFrameSize() {
		var stage = $('.abmm-preview-stage')[0];
		var width = PREVIEW_WIDTHS[state.previewViewport] || PREVIEW_WIDTHS.desktop;
		return { width: width, height: stage ? Math.max(stage.offsetHeight, 200) : 600 };
	}

	function applyPreviewZoom() {
		var shell = $('.abmm-preview-shell')[0];
		var stage = shell && shell.querySelector('.abmm-preview-stage');
		var sizer = shell && shell.querySelector('.abmm-preview-sizer');
		var preview = stage && stage.querySelector('.abmm-preview');
		if (!stage || !sizer) return;
		var device = state.previewViewport;
		var scale = previewCanvas ? previewCanvas.view().scale : 1;
		// The browser frame grows to hold an open dropdown, so the panel sits
		// inside the window instead of hanging below it.
		if (preview) {
			preview.style.minHeight = '';
			if (device === 'desktop') {
				var previewTop = preview.getBoundingClientRect().top;
				var needed = 0;
				$(preview).find('.abmm-mega').filter(':visible').each(function () {
					needed = Math.max(needed, (this.getBoundingClientRect().bottom - previewTop) / scale + 24);
				});
				if (needed) preview.style.minHeight = Math.ceil(needed) + 'px';
			}
		}
		var width = PREVIEW_WIDTHS[device] || PREVIEW_WIDTHS.desktop;
		stage.style.width = width + 'px';
		sizer.style.width = width + 'px';
		if (previewCanvas) previewCanvas.refresh();
	}

	var HINT_KEY = 'abmmCanvasHintSeen';

	function hideCanvasHint() {
		var $hint = $('.abmm-canvas-hint');
		if (!$hint.length || $hint.prop('hidden')) return;
		$hint.prop('hidden', true);
		try { window.localStorage.setItem(HINT_KEY, '1'); } catch (e) { /* private window */ }
	}

	function syncZoomState(view, mode) {
		// Once someone has moved the canvas, the gesture hint has done its job.
		if (mode === 'manual') hideCanvasHint();
		$('[data-abmm-zoom="fit"]').attr('aria-pressed', mode === 'fit' ? 'true' : 'false');
	}

	function initPreviewZoom() {
		var shell = $('.abmm-preview-shell')[0];
		var sizer = shell && shell.querySelector('.abmm-preview-sizer');
		try { if (window.localStorage.getItem(HINT_KEY)) $('.abmm-canvas-hint').prop('hidden', true); } catch (e) { /* private window */ }
		// The hint is a one-time nudge: it never stays over the frame for long.
		setTimeout(hideCanvasHint, 8000);
		if (shell && sizer && window.ABMMPreviewCanvas) {
			previewCanvas = window.ABMMPreviewCanvas.create({
				shell: shell,
				world: sizer,
				content: previewFrameSize,
				fitHeight: function () { return state.previewViewport !== 'desktop'; },
				device: function () { return state.previewViewport; },
				userId: (window.abmmAdmin && window.abmmAdmin.userId) || 0,
				onChange: syncZoomState,
			});
			previewCanvas.restore();
		}
		$('[data-abmm-zoom="fit"]').on('click', function () {
			if (previewCanvas) previewCanvas.fit(true);
		});
		$(window).on('resize', function () { if (previewCanvas) previewCanvas.refresh(); });
		var stage = $('.abmm-preview-stage')[0];
		if (stage && typeof window.ResizeObserver === 'function') {
			// A fitted canvas follows the frame when its height changes. Resize in
			// the next frame: changing the stage inside the observer's own
			// callback makes browsers report a ResizeObserver loop.
			var resizeFrame = 0;
			new window.ResizeObserver(function () {
				window.cancelAnimationFrame(resizeFrame);
				resizeFrame = window.requestAnimationFrame(applyPreviewZoom);
			}).observe(stage);
		}
	}

	/* ---------------------------------------------------------------------
	 * Phone and tablet previews, and every preview of a Classic menu: the live
	 * markup, stylesheet and script in a frame at the device width, so the
	 * two-tap accordion, the sticky drawer CTA and every media query behave
	 * exactly as on the site.
	 * ------------------------------------------------------------------- */
	var deviceFrame = { seq: 0, timer: null, state: null, viewport: '' };

	function devicePreviewAvailable() {
		var assets = window.abmmAdmin && window.abmmAdmin.previewAssets;
		return !!(assets && assets.css && assets.js && typeof window.fetch === 'function' && typeof window.FormData === 'function');
	}

	function scriptJson(value) {
		return JSON.stringify(value).replace(/</g, '\\u003c');
	}

	function deviceDocument(html, menuAssets) {
		// Classic (Easy Mega Menu) menus bring their own stylesheet and script.
		var assets = menuAssets && menuAssets.css && menuAssets.js ? $.extend({}, window.abmmAdmin.previewAssets, menuAssets) : window.abmmAdmin.previewAssets;
		var inlineCss = menuAssets && menuAssets.inlineCss ? '<style>' + String(menuAssets.inlineCss).replace(/<\//g, '<\\/') + '</style>' : '';
		var lang = document.documentElement.getAttribute('lang') || 'en';
		return '<!doctype html><html lang="' + esc(lang) + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
			'<link rel="stylesheet" href="' + esc(assets.css) + '">' +
			(assets.kitCss ? '<link rel="stylesheet" href="' + esc(assets.kitCss) + '">' : '') +
			(assets.looksCss ? '<link rel="stylesheet" href="' + esc(assets.looksCss) + '">' : '') +
			(assets.fixesCss ? '<link rel="stylesheet" href="' + esc(assets.fixesCss) + '">' : '') + inlineCss +
			'<style>html,body{margin:0;background:#fff}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1e1e1e}' +
			'.abmm-preview-doc__page{padding:28px 20px;display:grid;gap:14px}.abmm-preview-doc__page span{display:block;height:12px;border-radius:6px;background:#eef1f6}' +
			'.abmm-preview-doc__page .is-title{height:26px;width:72%}.abmm-preview-doc__page .is-short{width:46%}' +
			'.abmm-canvas-selected{outline:2px solid #2457ff!important;outline-offset:2px!important;border-radius:6px}</style>' +
			// The editor replays the drawer state after every change; while it
			// does, the live script must not move focus out of the field the
			// user is typing in.
			'<script>(function(){var p=HTMLElement.prototype,f=p.focus;p.focus=function(){if(window.__abmmQuiet)return;return f.apply(this,arguments);};var s=Element.prototype.scrollIntoView;if(s)Element.prototype.scrollIntoView=function(){if(window.__abmmQuiet)return;return s.apply(this,arguments);};})();</script>' +
			'</head><body class="abmm-preview-doc">' + html +
			'<div class="abmm-preview-doc__page" aria-hidden="true"><span class="is-title"></span><span></span><span class="is-short"></span><span></span><span></span><span class="is-short"></span></div>' +
			'<script>window.abmmRuntime=' + scriptJson(assets.runtime || {}) + ';</script>' +
			'<script src="' + esc(assets.js) + '"></script></body></html>';
	}

	function frameHeader(frame) {
		var doc = frame && frame.contentDocument;
		// Classic (Easy Mega Menu) menus render the same parts with emm- names.
		return doc ? doc.querySelector('.abmm-header, .emm-header') : null;
	}

	function framePrefix(header) {
		return header && header.classList.contains('emm-header') ? 'emm' : 'abmm';
	}

	/** Where the user is in the device menu, so a re-render can return there. */
	function captureFrameState(frame) {
		var header = frameHeader(frame);
		if (!header) return deviceFrame.state;
		var p = framePrefix(header);
		var open = header.querySelector('.' + p + '-nav__list > .' + p + '-nav__item.is-open');
		var drawer = header.querySelector('.' + p + '-nav__drawer');
		// Classic sections have no collapse toggles to replay.
		var sections = open && p === 'abmm' ? Array.prototype.slice.call(open.querySelectorAll('.abmm-mega__section')) : [];
		var activeSection = open && p === 'emm' ? open.querySelector('.emm-mega__section.is-open') : null;
		var expanded = Object.create(null);
		sections.forEach(function (section) {
			var id = section.getAttribute('data-abmm-section');
			if (id) expanded[id] = !section.classList.contains('is-collapsed');
		});
		return {
			open: header.classList.contains('is-mobile-open'),
			itemId: open ? open.getAttribute('data-' + p + '-item-id') : null,
			cat: activeSection ? String(activeSection.getAttribute('data-emm-section') || '') : '',
			expanded: expanded,
			scroll: drawer ? drawer.scrollTop : 0,
		};
	}

	function restoreFrameState(frame, saved) {
		var header = frameHeader(frame);
		var win = frame.contentWindow;
		if (!header || !win || !saved) return;
		var desktop = state.previewViewport === 'desktop';
		// On desktop, a dropdown open in the editor is the one to show.
		var menuItems = getMenu().items || [];
		var edited = desktop ? menuItems[state.editingItemIndex] : null;
		var editedCat = edited ? (edited.categories || [])[state.editingCatIndex] : null;
		var catId = editedCat ? String(editedCat.id) : saved.cat;
		win.__abmmQuiet = true;
		try {
			var p = framePrefix(header);
			var toggle = header.querySelector('.' + p + '-nav__toggle');
			if (saved.open && toggle && toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
			var itemId = edited ? String(edited.id) : saved.itemId;
			var item = itemId ? header.querySelector('.' + p + '-nav__list > [data-' + p + '-item-id="' + cssEscape(itemId) + '"]') : null;
			var trigger = item && item.querySelector('[data-' + p + '-mega-trigger]');
			if ((saved.open || desktop) && trigger) {
				trigger.click();
				var cat = desktop && catId ? item.querySelector('[data-' + p + '-cat="' + cssEscape(catId) + '"]') : null;
				if (cat) cat.click();
				Array.prototype.forEach.call(item.querySelectorAll('.abmm-mega__section'), function (section) {
					var want = saved.expanded[section.getAttribute('data-abmm-section')];
					var button = section.querySelector('[data-abmm-section-toggle]');
					if (typeof want === 'boolean' && button && want === section.classList.contains('is-collapsed')) button.click();
				});
			}
			var drawer = header.querySelector('.' + p + '-nav__drawer');
			if (drawer) drawer.scrollTop = saved.scroll || 0;
		} finally {
			// The live script focuses in an animation frame; stay quiet past it.
			win.requestAnimationFrame(function () {
				win.requestAnimationFrame(function () { win.__abmmQuiet = false; });
			});
		}
	}

	/** The desktop frame holds whatever panel is open, so nothing is clipped. */
	function sizeDesktopFrame(frame) {
		var doc = frame.contentDocument;
		if (!doc || state.previewViewport !== 'desktop') return;
		var needed = PREVIEW_SCREEN_HEIGHTS.desktop;
		Array.prototype.forEach.call(doc.querySelectorAll('.emm-mega'), function (panel) {
			if (panel.getClientRects().length) needed = Math.max(needed, Math.ceil(panel.getBoundingClientRect().bottom) + 24);
		});
		frame.style.height = Math.min(needed, PREVIEW_DESKTOP_MAX_HEIGHT) + 'px';
	}

	function watchDesktopFrame(frame) {
		var doc = frame.contentDocument;
		var win = frame.contentWindow;
		if (!doc || !doc.body || !win || !win.MutationObserver || state.previewViewport !== 'desktop') return;
		sizeDesktopFrame(frame);
		var pending = 0;
		new win.MutationObserver(function () {
			win.cancelAnimationFrame(pending);
			pending = win.requestAnimationFrame(function () { sizeDesktopFrame(frame); });
		}).observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
	}

	function bindDeviceFrame(frame) {
		var doc = frame.contentDocument;
		if (!doc) return;
		if (previewCanvas) previewCanvas.bindFrame(frame);
		doc.addEventListener('click', function (event) {
			var target = event.target;
			if (!target || !target.closest) return;
			// Links mirror the live destination but must not leave the editor.
			if (target.closest('a[href]')) event.preventDefault();
			// Clicks replayed to restore the frame's state are not selections.
			if (frame.contentWindow && frame.contentWindow.__abmmQuiet) return;
			var selection = previewSelectionFrom(target, 'frame');
			if (selection) selectFromPreview(selection);
			setTimeout(function () {
				if (frame.isConnected && frame.contentDocument === doc) deviceFrame.state = captureFrameState(frame);
			}, 0);
		}, true);
		var drawer = doc.querySelector('.abmm-nav__drawer, .emm-nav__drawer');
		if (drawer) {
			drawer.addEventListener('scroll', function () {
				if (frame.isConnected && frame.contentDocument === doc && deviceFrame.state) deviceFrame.state.scroll = drawer.scrollTop;
			}, { passive: true });
		}
	}

	function writeDeviceFrame(frame, html, menuAssets) {
		var $preview = $('#abmm-preview');
		if (frameHeader(frame)) deviceFrame.state = captureFrameState(frame);
		frame.onload = function () {
			if (!frame.isConnected) return;
			bindDeviceFrame(frame);
			restoreFrameState(frame, deviceFrame.state);
			watchDesktopFrame(frame);
			markCanvasSelection();
			$preview.removeClass('is-loading');
		};
		frame.srcdoc = deviceDocument(html, menuAssets);
	}

	function requestDeviceMarkup(frame, seq) {
		var body = new window.FormData();
		body.append('action', 'abmm_preview_markup');
		body.append('nonce', window.abmmAdmin.nonce);
		body.append('menu_id', state.menuId || '');
		body.append('menu_data', JSON.stringify(getMenu()));
		window.fetch(window.abmmAdmin.ajaxUrl, { method: 'POST', body: body, credentials: 'same-origin' })
			.then(function (response) { return response.json(); })
			.then(function (result) {
				if (seq !== deviceFrame.seq || !frame.isConnected) return;
				if (!result || !result.success || !result.data || typeof result.data.html !== 'string') throw new Error('preview');
				writeDeviceFrame(frame, result.data.html, result.data.assets);
			})
			.catch(function () {
				if (seq !== deviceFrame.seq || !frame.isConnected) return;
				// Fall back to the built-in preview rather than an empty frame.
				deviceFrame.failed = true;
				renderPreview();
			});
	}

	/** Returns true when the device frame handles this render. */
	function renderDeviceFrame() {
		// Invalidate the previous render immediately, including during the edit debounce.
		clearTimeout(deviceFrame.timer);
		var seq = ++deviceFrame.seq;
		var device = state.previewViewport;
		var classic = String((getMenu().settings || {}).render_mode || '') === 'emm-classic';
		if ((device === 'desktop' && !classic) || deviceFrame.failed || !devicePreviewAvailable()) return false;
		var $preview = $('#abmm-preview');
		var $frame = $preview.find('iframe.abmm-preview-device');
		if (!$frame.length || deviceFrame.viewport !== device) {
			deviceFrame.viewport = device;
			deviceFrame.state = { open: device !== 'desktop' && state.previewMobileOpen, itemId: null, cat: '', expanded: Object.create(null), scroll: 0 };
			$preview.empty().addClass('has-device-frame is-loading').attr('data-abmm-preview-state', device + '-frame').append(
				$('<iframe class="abmm-preview-device"></iframe>')
					.attr('title', device === 'mobile' ? __('Phone preview', 'ashbi-mega-menu') : device === 'tablet' ? __('Tablet preview', 'ashbi-mega-menu') : __('Desktop preview', 'ashbi-mega-menu'))
					.css({ width: PREVIEW_WIDTHS[device] + 'px', height: PREVIEW_SCREEN_HEIGHTS[device] + 'px' })
			);
			applyPreviewZoom();
			requestDeviceMarkup($preview.find('iframe.abmm-preview-device')[0], seq);
			return true;
		}
		deviceFrame.timer = setTimeout(function () { requestDeviceMarkup($frame[0], seq); }, 200);
		return true;
	}

	/* ---------------------------------------------------------------------
	 * Selecting in the preview selects in the editor.
	 * ------------------------------------------------------------------- */
	function previewSelectionFrom(target, source) {
		var itemEl = target.closest('[data-abmm-preview-item], .abmm-nav__list > [data-abmm-item-id], .emm-nav__list > [data-emm-item-id]');
		var itemId = null;
		if (itemEl && itemEl.hasAttribute('data-abmm-preview-item')) {
			var item = (getMenu().items || [])[Number(itemEl.getAttribute('data-abmm-preview-item'))];
			if (item) itemId = String(item.id);
		} else if (itemEl) {
			itemId = itemEl.getAttribute('data-abmm-item-id') || itemEl.getAttribute('data-emm-item-id');
		}

		var linkEl = target.closest('[data-abmm-link-id]');
		if (linkEl && itemId !== null) {
			var section = linkEl.closest('[data-abmm-section], [data-emm-section]');
			var catId = section && (section.getAttribute('data-abmm-section') || section.getAttribute('data-emm-section'));
			return { kind: 'link', id: linkEl.getAttribute('data-abmm-link-id'), itemId: itemId, catId: catId, source: source };
		}
		// Classic (Easy Mega Menu) frames use emm- names for the same parts.
		var catEl = target.closest('[data-abmm-cat], [data-emm-cat]');
		if (catEl && itemId !== null) return { kind: 'cat', id: catEl.getAttribute('data-abmm-cat') || catEl.getAttribute('data-emm-cat'), itemId: itemId, source: source };
		if (target.closest('.abmm-nav__cta, .emm-nav__cta')) return { kind: 'cta', source: source };
		return itemId === null ? null : { kind: 'item', id: itemId, source: source };
	}

	function findLinkLocation(selection) {
		var items = getMenu().items || [];
		var itemIndex = items.findIndex(function (item) { return String(item.id) === selection.itemId; });
		if (itemIndex < 0) return null;
		var item = items[itemIndex];
		function matchesLink(link) { return String(link.id) === selection.id; }
		if (!selection.catId) {
			return (item.links || []).some(matchesLink) ? { itemIndex: itemIndex, catIndex: -1 } : null;
		}
		var categories = item.categories || [];
		var catIndex = categories.findIndex(function (cat) { return String(cat.id) === selection.catId; });
		if (catIndex < 0) return null;
		var cat = categories[catIndex];
		var groups = Array.isArray(cat.groups) && cat.groups.length ? cat.groups : [{ links: cat.links || [] }];
		return groups.some(function (group) { return (group.links || []).some(matchesLink); })
			? { itemIndex: itemIndex, catIndex: catIndex } : null;
	}

	function revealInInspector($element) {
		if (!$element || !$element.length) return;
		var element = $element[0];
		if (element.scrollIntoView) element.scrollIntoView({ block: 'nearest', behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		$element.removeClass('abmm-just-selected');
		void element.offsetWidth;
		$element.addClass('abmm-just-selected');
		setTimeout(function () { $element.removeClass('abmm-just-selected'); }, 1200);
	}

	function openMegaEditorFor(itemIndex) {
		if (state.editingItemIndex !== itemIndex) {
			if (state.editingItemIndex >= 0) closeMegaEditor();
			openMegaEditor(itemIndex, document.activeElement);
		}
	}

	function selectFromPreview(selection) {
		var items = getMenu().items || [];
		state.canvasSelection = selection;
		if (state.builderSection !== 'content') setBuilderSection('content');
		if (selection.kind === 'cta') {
			if (state.editingItemIndex >= 0) closeMegaEditor();
			revealInInspector($('#abmm-cta-label').closest('.abmm-field, .abmm-builder-panel, p, div').first());
		} else if (selection.kind === 'item') {
			var itemIndex = items.map(function (item) { return String(item.id); }).indexOf(selection.id);
			if (itemIndex < 0) return;
			if (state.editingItemIndex >= 0 && items[itemIndex].type === 'mega') {
				openMegaEditorFor(itemIndex);
			} else {
				if (state.editingItemIndex >= 0) closeMegaEditor();
				var $row = $('#abmm-nav-items > .abmm-nav-item-row').eq(itemIndex);
				expandNavRow($row, true);
				revealInInspector($row);
			}
		} else if (selection.kind === 'cat') {
			var catItem = items.findIndex(function (item) { return String(item.id) === selection.itemId; });
			if (catItem < 0) return;
			var catIndex = (items[catItem].categories || []).findIndex(function (cat) { return String(cat.id) === selection.id; });
			if (catIndex < 0) return;
			openMegaEditorFor(catItem);
			selectCategory(catIndex);
			revealInInspector($('#abmm-cat-list .abmm-cat-row').eq(catIndex));
		} else if (selection.kind === 'link') {
			var where = findLinkLocation(selection);
			if (!where) return;
			openMegaEditorFor(where.itemIndex);
			if (where.catIndex >= 0 && state.editingCatIndex !== where.catIndex) selectCategory(where.catIndex);
			revealInInspector($('#abmm-mega-editor .abmm-link-row').filter(function () { return String($(this).data('id')) === selection.id; }).first());
		}
		markCanvasSelection();
	}

	function previewItemNode(root, itemId) {
		var index = (getMenu().items || []).findIndex(function (item) { return String(item.id) === itemId; });
		if (index < 0) return null;
		var escaped = cssEscape(itemId);
		return root.querySelector('[data-abmm-preview-item="' + index + '"]') ||
			root.querySelector('.abmm-nav__list > [data-abmm-item-id="' + escaped + '"], .emm-nav__list > [data-emm-item-id="' + escaped + '"]');
	}

	/** Outline the selected element in whichever preview is showing. */
	function markCanvasSelection() {
		var selection = state.canvasSelection;
		var roots = [$('#abmm-preview')[0]];
		var frame = $('#abmm-preview iframe.abmm-preview-device')[0];
		if (frame && frame.contentDocument) roots.push(frame.contentDocument);
		roots.forEach(function (root) {
			if (!root || !root.querySelectorAll) return;
			Array.prototype.forEach.call(root.querySelectorAll('.abmm-canvas-selected'), function (el) { el.classList.remove('abmm-canvas-selected'); });
			if (!selection) return;
			var el = null;
			if (selection.kind === 'link' || selection.kind === 'cat') {
				var scope = previewItemNode(root, selection.itemId);
				if (!scope) return;
				var id = cssEscape(selection.id);
				if (selection.kind === 'cat') {
					el = scope.querySelector('[data-abmm-cat="' + id + '"], [data-emm-cat="' + id + '"]');
				} else {
					if (selection.catId) {
						var cat = cssEscape(selection.catId);
						scope = scope.querySelector('[data-abmm-section="' + cat + '"], [data-emm-section="' + cat + '"]');
					}
					el = scope && scope.querySelector('[data-abmm-link-id="' + id + '"] > :is(a, span)');
				}
			} else if (selection.kind === 'cta') el = Array.prototype.filter.call(root.querySelectorAll('.abmm-nav__cta, .emm-nav__cta'), function (cta) { return cta.getClientRects().length; })[0] || null;
			else if (selection.kind === 'item') {
				var li = previewItemNode(root, selection.id);
				el = li && li.querySelector(':scope > .abmm-nav__link, :scope > .emm-nav__link');
			}
			if (el) el.classList.add('abmm-canvas-selected');
		});
	}

	function cssEscape(value) {
		return window.CSS && window.CSS.escape ? window.CSS.escape(value) : String(value).replace(/["\\]/g, '\\$&');
	}

	function renderPreview() {
		syncSettingsFromForm();
		var m = getMenu();
		var s = m.settings || {};
		var style = settingsStyleAttr(s);
		var className = settingsClassList(s);
		var previewDrawerId = 'abmm-preview-drawer';
		syncCustomPresetSwatch(s);
		if (renderDeviceFrame()) {
			refreshNavSummaries();
			renderReadiness();
			renderDesignWarnings();
			markDirtyState();
			return;
		}
		deviceFrame.viewport = '';
		$('#abmm-preview').removeClass('has-device-frame is-loading');

		var mobilePreview = state.previewViewport !== 'desktop';
		var items = m.items || [];
		if (!mobilePreview && state.previewItemId === null) {
			var firstMega = items.find(function (item) { return item.type === 'mega'; });
			if (firstMega) state.previewItemId = String(firstMega.id);
		}
		var selectedIndex = items.findIndex(function (item) {
			return item.type === 'mega' && String(item.id) === state.previewItemId;
		});
		var selectedItem = items[selectedIndex];
		if (!selectedItem && mobilePreview) {
			state.previewDrill = 'root';
			state.previewItemId = null;
			state.previewCategoryId = '';
		}
		if (state.previewCategoryId && selectedItem && !(selectedItem.categories || []).some(function (cat) {
			return String(cat.id) === state.previewCategoryId;
		})) {
			state.previewCategoryId = '';
			if (mobilePreview && state.previewDrill === 'links') state.previewDrill = 'cats';
		}

		var itemsHtml = '';
		(m.items || []).forEach(function (item, idx) {
			var isMega = item.type === 'mega';
			var previewPanelId = 'abmm-preview-panel-' + idx;
			itemsHtml +=
				'<li class="abmm-nav__item' +
				(isMega ? ' abmm-nav__item--mega' : '') +
				'" data-abmm-preview-item="' + idx + '">' +
				(isMega
					? '<button type="button" class="abmm-nav__link abmm-nav__link--toggle" aria-expanded="false" aria-controls="' +
					  previewPanelId +
					  '" data-abmm-mega-trigger>' +
					  esc(item.label) +
					  ' <svg class="abmm-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>'
					: previewLinkMarkup(item, 'abmm-nav__link', esc(item.label), true));

			if (
				isMega &&
				((item.mega_style === 'features' && item.links && item.links.length) ||
					((!item.mega_style || item.mega_style === 'platforms') &&
						item.categories &&
						item.categories.length))
			) {
				itemsHtml += renderMegaPreview(item, idx, idx === selectedIndex ? state.previewCategoryId : '');
			}
			itemsHtml += '</li>';
		});

		function previewBrandMarkup(location) {
			if (!m.brand || !m.brand.show || (!m.brand.logo_url && !m.brand.logo_dark_url && !m.brand.title)) return '';
			var brandLogo = s.preset === 'dark' && m.brand.logo_dark_url ? m.brand.logo_dark_url : m.brand.logo_url;
			var brandLogoHeight = Math.min(80, Math.max(16, parseInt(m.brand.logo_height, 10) || 40));
			var content =
				(brandLogo
					? '<img class="abmm-nav__brand-logo" src="' +
					  esc(brandLogo) +
					  '" alt="' +
					  esc(m.brand.alt || m.brand.title || '') +
					  '" style="--abmm-brand-logo-height:' +
					  brandLogoHeight +
					  'px" />'
					: '') +
				(m.brand.title ? '<span class="abmm-nav__brand-title">' + esc(m.brand.title) + '</span>' : '');
			var className = 'abmm-nav__brand abmm-nav__brand--' + location;
			return m.brand.url
				? '<a ' + previewLinkAttrs(m.brand, className) + ' href="' + esc(m.brand.url) + '">' + content + '</a>'
				: '<span class="' + className + '">' + content + '</span>';
		}

		function previewContextMarkup(location) {
			if (!m.context || !m.context.show || !m.context.label) return '';
			var className = 'abmm-nav__context abmm-nav__context--' + location;
			var content =
				'<span class="screen-reader-text">' + esc(__('Current section:', 'ashbi-mega-menu')) + ' </span>' +
				'<span class="abmm-nav__context-label">' +
				 esc(m.context.label) +
				'</span>';
			return m.context.url
				? '<a ' + previewLinkAttrs(m.context, className) + ' href="' + esc(m.context.url) + '">' + content + '</a>'
				: '<span class="' + className + '">' + content + '</span>';
		}

		function previewCtaMarkup(location) {
			if (!m.cta || !m.cta.show || !m.cta.label) return '';
			var href = esc(m.cta.url || '#');
			return '<a ' + previewLinkAttrs(m.cta, 'abmm-nav__cta abmm-nav__cta--' + location) + ' href="' + href + '">' + esc(m.cta.label) + '</a>';
		}

		var mobileOpen = mobilePreview && state.previewMobileOpen;
		var drillMarkup =
			mobilePreview && state.previewDrill !== 'root'
				? '<div class="abmm-preview-mobile-bar"><button type="button" data-abmm-preview-back aria-label="' + esc(__('Back to menu', 'ashbi-mega-menu')) + '">&larr; <span>' + esc(__('Back', 'ashbi-mega-menu')) + '</span></button><strong>' +
				  esc(state.previewDrill === 'links' ? __('Choose a link', 'ashbi-mega-menu') : __('Choose a section', 'ashbi-mega-menu')) +
				  '</strong></div>'
				: '';
		var mobileToggleLabel = mobileOpen ? __('Close menu', 'ashbi-mega-menu') : __('Open menu', 'ashbi-mega-menu');

		var html =
			'<div class="' +
			className +
			(mobilePreview ? ' abmm-force-mobile' : '') +
			(mobileOpen ? ' is-mobile-open' : '') +
			(mobilePreview && state.previewDrill !== 'root' ? ' abmm-is-drilling' : '') +
			'" style="' +
			esc(style) +
			'">' +
			'<nav class="abmm-nav" aria-label="' + esc(m.title || __('Menu', 'ashbi-mega-menu')) + '">' +
			'<div class="abmm-nav__bar">' +
			previewBrandMarkup('bar') +
			previewContextMarkup('bar') +
			'<button type="button" class="abmm-nav__toggle" aria-expanded="' +
			(mobileOpen ? 'true' : 'false') +
			'" aria-controls="' +
			previewDrawerId +
			'" aria-label="' +
			mobileToggleLabel +
			'"><span class="abmm-nav__toggle-box" aria-hidden="true"><span class="abmm-nav__toggle-bar"></span></span></button>' +
			previewCtaMarkup('bar') +
			'</div>' +
			'<div class="abmm-nav__drawer" id="' +
			previewDrawerId +
			'">' +
			/* No title row: as on the live site, the bar's toggle turns into the close button. */
			drillMarkup +
			'<div class="abmm-nav__inner">' +
			previewBrandMarkup('drawer') +
			previewContextMarkup('drawer') +
			'<ul class="abmm-nav__list">' +
			itemsHtml +
			'</ul>' +
			previewCtaMarkup('drawer') +
			'</div></div>' +
			'<button type="button" class="abmm-nav__backdrop" data-abmm-preview-backdrop' + (mobileOpen ? '' : ' hidden') + ' aria-label="' + esc(__('Close menu', 'ashbi-mega-menu')) + '"></button>' +
			'</nav></div>' +
			// A quiet page under the menu, so the desktop frame reads as a website.
			(mobilePreview ? '' : '<div class="abmm-preview-page" aria-hidden="true"><span class="abmm-preview-page__eyebrow"></span><span class="abmm-preview-page__title"></span><span class="abmm-preview-page__title is-short"></span><span class="abmm-preview-page__line"></span><span class="abmm-preview-page__line is-short"></span><span class="abmm-preview-page__actions"><span></span><span></span></span></div>');

		var previewState = state.previewViewport + '-' + state.previewDrill;
		$('#abmm-preview').attr('data-abmm-preview-state', previewState).html(html);
		var previewStyle = styleCss(s.style, '#abmm-preview .abmm-header.abmm-header', false);
		// Device previews load the real stylesheet; the desktop one only needs the chosen shadow.
		var shadow = previewShadow();
		if (shadow) {
			var desk = '#abmm-preview .abmm-header.abmm-header:not(.abmm-force-mobile)';
			var small = family().shadow === 'hard' ? '2px 2px 0 var(--abmm-text)' : 'none';
			previewStyle += desk + ':not(.abmm-header--transparent),' + desk + ' .abmm-mega__inner{box-shadow:' + shadow + '}' +
				desk + ' .abmm-mega__cat.is-active,' + desk + ' .abmm-nav__cta{box-shadow:' + small + '}';
		}
		if (previewStyle) $('#abmm-preview').append($('<style id="abmm-preview-style"></style>').text(previewStyle));
		var $preview = $('#abmm-preview');
		$preview.find('.abmm-nav__brand-logo').on('error', function () {
			$(this).replaceWith(
				'<span class="abmm-preview-broken-logo" role="img" aria-label="' + esc(S.logoBroken) + '">' + esc(S.logoBroken) + '</span>'
			);
		});
		$preview.find('.abmm-header').toggleClass('abmm-force-mobile', mobilePreview);
		if (mobilePreview && state.previewDrill === 'root' && window.ABMMMenuSearch) {
			window.ABMMMenuSearch.init($preview.find('.abmm-header')[0]);
		}
		var $selected = $preview.find('[data-abmm-preview-item="' + selectedIndex + '"]');
		if (!mobilePreview || state.previewDrill !== 'root') {
			$selected.addClass('is-open');
			$selected.find('> .abmm-nav__link').attr('aria-expanded', 'true');
		}
		if (mobilePreview && state.previewDrill !== 'root') {
			$selected.attr('data-drill', state.previewDrill);
		}
		// Size the canvas once the open panel and the drill level are in place:
		// measured earlier, Fit sees every item plus the whole panel and shrinks
		// the phone or tablet frame.
		applyPreviewZoom();
		markCanvasSelection();

		$preview.off('.abmmpreview')
			.on('click.abmmpreview', 'a', function (event) {
				/* Preview links mirror the live destination but must not navigate away
				 * from the builder while a user is inspecting the layout. */
				event.preventDefault();
			})
			.on('click.abmmpreview', function (event) {
				// Clicking an element in the preview selects it in the editor.
				var selection = event.target && event.target.closest ? previewSelectionFrom(event.target, 'preview') : null;
				if (selection) setTimeout(function () { selectFromPreview(selection); }, 0);
			})
			.on('mouseenter.abmmpreview', '.abmm-nav__item--mega', function () {
				// As on the live site, hovering a desktop item opens its panel.
				if (mobilePreview || s.desktop_interaction === 'click') return;
				var item = items[Number($(this).data('abmm-preview-item'))];
				if (!item || String(item.id) === state.previewItemId) return;
				state.previewItemId = String(item.id);
				state.previewCategoryId = '';
				renderPreview();
			})
			.on('click.abmmpreview', '.abmm-nav__toggle', function () {
				var toggle = this;
				state.previewMobileOpen = !state.previewMobileOpen;
				if (!state.previewMobileOpen) {
					state.previewDrill = 'root';
					state.previewItemId = null;
					state.previewCategoryId = '';
				}
				renderPreview();
				setTimeout(function () { $('#abmm-preview').find('.abmm-nav__toggle').trigger('focus'); }, 0);
			})
			.on('click.abmmpreview', '[data-abmm-preview-drawer-close], [data-abmm-preview-backdrop]', function () {
				state.previewMobileOpen = false;
				state.previewDrill = 'root';
				state.previewItemId = null;
				state.previewCategoryId = '';
				renderPreview();
				setTimeout(function () { $('#abmm-preview .abmm-nav__toggle').trigger('focus'); }, 0);
			})
			.on('click.abmmpreview', '[data-abmm-preview-back]', function () {
				state.previewDrill = state.previewDrill === 'links' ? 'cats' : 'root';
				if (state.previewDrill === 'root') {
					state.previewItemId = null;
					state.previewCategoryId = '';
				}
				renderPreview();
				setTimeout(function () { $('#abmm-preview [data-abmm-preview-back]').trigger('focus'); }, 0);
			})
			.on('click.abmmpreview', '[data-abmm-preview-item] > .abmm-nav__link', function () {
				var $item = $(this).parent();
				if (!$item.hasClass('abmm-nav__item--mega')) return;
				var openedIndex = Number($item.data('abmm-preview-item'));
				var selected = items[openedIndex];
				if (!selected) return;
				state.previewItemId = String(selected.id);
				var directToLinks = selected && (selected.mega_style === 'features' || (selected.hide_category_bar && (selected.categories || []).length === 1));
				state.previewDrill = mobilePreview ? (directToLinks ? 'links' : 'cats') : 'root';
				state.previewCategoryId = '';
				renderPreview();
				if (mobilePreview) {
					setTimeout(function () {
						var selector = state.previewDrill === 'links' ? '.abmm-mega__panel a, .abmm-mega__grid a' : '.abmm-mega__cat';
						$('#abmm-preview').find(selector).filter(':visible').first().trigger('focus');
					}, 0);
				} else {
					// The render replaces the button that had focus: give it back to the new one.
					setTimeout(function () {
						$('#abmm-preview [data-abmm-preview-item="' + openedIndex + '"] > .abmm-nav__link').first().trigger('focus');
					}, 0);
				}
			})
			.on('click.abmmpreview mouseenter.abmmpreview', '.abmm-mega__cat', function (event) {
			if (event.type === 'mouseenter' && mobilePreview) return;
			var catId = $(this).data('abmm-cat');
			state.previewCategoryId = String(catId);
			if (mobilePreview && event.type === 'click') state.previewDrill = 'links';
			var $mega = $(this).closest('.abmm-mega');
			$mega.find('.abmm-mega__section').each(function () {
				var on = $(this).data('abmm-section') === catId;
				$(this).toggleClass('is-open', on);
				$(this).find('.abmm-mega__cat').toggleClass('is-active', on).attr('aria-expanded', on ? 'true' : 'false');
				$(this).find('.abmm-mega__panel').toggleClass('is-active', on).prop('hidden', !on);
			});
			if (mobilePreview && event.type === 'click') {
				renderPreview();
				setTimeout(function () {
					$('#abmm-preview').find('.abmm-mega__panel:not([hidden]) a, .abmm-mega__grid a').filter(':visible').first().trigger('focus');
				}, 0);
			}
		});
		refreshNavSummaries();
		renderReadiness();
		renderDesignWarnings();
		markDirtyState();
	}

	// Keep each inspector row's summary ("3 categories · 12 links") current.
	function refreshNavSummaries() {
		var items = (getMenu() && getMenu().items) || [];
		$('#abmm-nav-items > .abmm-nav-item-row').each(function () {
			var id = $(this).data('id');
			var item = items.find(function (candidate) { return candidate.id === id; });
			if (!item) return;
			var text = navSummaryText(item);
			$(this).find('.abmm-mega-style-badge, .abmm-nav-item-row__url').text(text).attr('title', text);
		});
	}

	function renderMegaPreview(item, itemIndex, categoryId) {
		var style = item.mega_style || 'platforms';
		var cols = previewNumberValue(item.columns, style === 'features' ? 2 : 3, 1, 4);
		var previewPanelId = 'abmm-preview-panel-' + (itemIndex == null ? 0 : itemIndex);

		if (style === 'features') {
			var featLinks = '';
			(item.links || []).forEach(function (link) {
				var featureContent =
					'<span class="abmm-mega__grid-icon">' +
					iconMarkup(link.icon, link.icon_url, 'abmm-icon abmm-icon--sm', link.icon_color, link.icon_size, link) +
					'</span>' +
					(link.description
						? '<span class="abmm-mega__grid-copy"><span class="abmm-mega__grid-label">' + esc(link.label) + '</span><span class="abmm-mega__grid-description">' + esc(link.description) + '</span></span>'
						: '<span class="abmm-mega__grid-label">' + esc(link.label) + '</span>');
				featLinks +=
					'<li class="abmm-mega__grid-item"' + (link.id ? ' data-abmm-link-id="' + esc(link.id) + '"' : '') + '>' +
					previewLinkMarkup(link, 'abmm-mega__grid-link', featureContent, false) +
					'</li>';
			});
			return (
				'<div class="abmm-mega abmm-mega--features" id="' +
				previewPanelId +
				'" data-abmm-mega-panel data-abmm-style="features">' +
				'<div class="abmm-mega__inner abmm-mega__inner--features">' +
				'<ul class="abmm-mega__grid abmm-mega__grid--features" style="--abmm-grid-cols:' +
				cols +
				'">' +
				featLinks +
				'</ul>' + featuredPreviewMarkup(item) + '</div></div>'
			);
		}

		var cats = item.categories || [];
		var sections = '';
		var featuredHtml = featuredPreviewMarkup(item);

		cats.forEach(function (cat, i) {
			var active = categoryId ? String(cat.id) === categoryId : i === 0;
			var catId = String(cat.id || 'cat-' + i);
			var catUid = previewPanelId + '-cat-' + i + '-' + catId.replace(/[^A-Za-z0-9_-]/g, '-');
			ensureCategoryGroups(cat);
			var groups = cat.groups || [];
			var colsHtml = '';
			groups.forEach(function (group) {
				var links = '';
				(group.links || []).forEach(function (link) {
					var hasIcon = !!(link.icon || link.icon_url);
					var columnContent =
						(hasIcon
							? '<span class="abmm-mega__col-icon">' +
							  iconMarkup(link.icon, link.icon_url, 'abmm-icon abmm-icon--sm', link.icon_color, link.icon_size, link) +
							  '</span>'
							: '') +
						'<span class="abmm-mega__col-copy">' +
						'<span class="abmm-mega__col-label">' +
						esc(link.label) +
						'</span>' +
						(link.description ? '<span class="abmm-mega__col-description">' + esc(link.description) + '</span>' : '') +
						'</span>';
					links +=
						'<li class="abmm-mega__col-item"' + (link.id ? ' data-abmm-link-id="' + esc(link.id) + '"' : '') + '>' +
						previewLinkMarkup(link, 'abmm-mega__col-link' + (hasIcon ? ' has-icon' : ''), columnContent, false) +
						'</li>';
				});
				var colTitle = '';
				var colTitleId = group.title ? 'abmm-preview-col-' + uid() : '';
				if (group.title) {
					colTitle =
						'<div class="abmm-mega__col-title" id="' + colTitleId + '">' +
						(group.url
							? '<a href="' + esc(group.url) + '">' + esc(group.title) + '</a>'
							: esc(group.title)) +
						'</div>';
				}
				colsHtml +=
					'<div class="abmm-mega__col">' +
					colTitle +
					'<ul class="abmm-mega__col-list"' + (colTitleId ? ' aria-labelledby="' + colTitleId + '"' : '') + '>' +
					links +
					'</ul></div>';
			});

			sections +=
				'<section class="abmm-mega__section' +
				(active ? ' is-open' : '') +
				'" data-abmm-section="' +
				esc(catId) +
				'" style="' +
				iconScopeStyle(cat) +
				'">' +
				'<button type="button" class="abmm-mega__cat' +
				(active ? ' is-active' : '') +
				'" id="' +
				esc(catUid + '-trigger') +
				'" aria-controls="' +
				esc(catUid + '-panel') +
				'" data-abmm-cat="' +
				esc(catId) +
				'" aria-expanded="' +
				(active ? 'true' : 'false') +
				'">' +
				'<span class="abmm-mega__cat-icon">' +
				iconMarkup(cat.icon, cat.icon_url, 'abmm-icon abmm-icon--lg', cat.icon_color, cat.icon_size, cat) +
				'</span>' +
				'<span class="abmm-mega__cat-text">' +
				'<span class="abmm-mega__cat-title">' +
				esc(cat.title) +
				'</span>' +
				(cat.description
					? '<span class="abmm-mega__cat-desc">' + esc(cat.description) + '</span>'
					: '') +
				'</span><span class="abmm-mega__cat-chevron" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 12 12"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>' +
				'<div class="abmm-mega__panel' +
				(active ? ' is-active' : '') +
				'" id="' +
				esc(catUid + '-panel') +
				'" role="region" aria-labelledby="' +
				esc(catUid + '-trigger') +
				'" data-abmm-panel="' +
				esc(catId) +
				'"' +
				(active ? '' : ' hidden') +
				'>' +
				(cat.panel_title
					? '<p class="abmm-mega__panel-title">' +
					  (cat.panel_url
							? '<a href="' + esc(cat.panel_url) + '">' + esc(cat.panel_title) + '</a>'
							: esc(cat.panel_title)) +
					  '</p>'
					: '') +
				'<div class="abmm-mega__columns" style="--abmm-col-count:' +
				Math.max(1, groups.length) +
				'">' +
				colsHtml +
				'</div>' + featuredHtml + '</div></section>';
		});

		var hideCategoryBar = !!item.hide_category_bar && cats.length === 1;
		return (
			'<div class="abmm-mega abmm-mega--platforms' +
			(hideCategoryBar ? ' abmm-mega--columns-only' : '') +
			'" id="' +
			previewPanelId +
			'" data-abmm-mega-panel data-abmm-style="platforms">' +
			'<div class="abmm-mega__inner">' +
			'<div class="abmm-mega__accordion">' +
			sections +
			'</div></div></div>'
		);
	}

	/* ---------- Icons ---------- */
	function iconScopeStyle(style) {
		style = style || {};
		var vars = [];
		function addColor(name, value) {
			var safe = previewColorValue(value, '');
			if (safe) vars.push(name + safe);
		}
		addColor('--abmm-icon-color:', style.icon_color);
		addColor('--abmm-icon-hover:', style.icon_hover_color);
		addColor('--abmm-icon-active:', style.icon_active_color);
		if (style.icon_size) vars.push('--abmm-icon-size:' + previewNumberValue(style.icon_size, 22, 12, 64) + 'px');
		addColor('--abmm-icon-background:', style.icon_background);
		addColor('--abmm-icon-border:', style.icon_border_color);
		if (style.icon_radius !== '' && style.icon_radius != null) {
			vars.push('--abmm-icon-radius:' + previewNumberValue(style.icon_radius, 0, 0, 24) + 'px');
		}
		return esc(vars.join(';') + (vars.length ? ';' : ''));
	}

	function iconMarkup(key, url, cls, color, size, styleData) {
		cls = cls || 'abmm-icon';
		var inlineStyle = iconScopeStyle(styleData || {
			icon_color: color,
			icon_size: size,
		});
		var style = inlineStyle ? ' style="' + inlineStyle + '"' : '';
		if (color) cls += ' abmm-icon--colored';
		if (url) {
			return '<img src="' + esc(url) + '" class="' + cls + ' abmm-icon--custom" alt=""' + style + ' />';
		}
		if (key && abmmAdmin.icons[key]) {
			return '<span class="' + cls + '"' + style + '>' + abmmAdmin.icons[key] + '</span>';
		}
		return '<span class="' + cls + '"' + style + '>' + (abmmAdmin.icons.link || '') + '</span>';
	}

	function initIconModal() {
		var $grid = $('#abmm-icon-grid').empty();
		Object.keys(abmmAdmin.icons).forEach(function (key) {
			var label = abmmAdmin.iconLabels[key] || key;
			$grid.append(
				'<button type="button" class="abmm-icon-option" data-icon="' +
					esc(key) +
					'" title="' +
					esc(label) +
					'">' +
					abmmAdmin.icons[key] +
					'<span>' +
					esc(label) +
					'</span></button>'
			);
		});

		$('#abmm-icon-grid').on('click', '.abmm-icon-option', function () {
			applyIcon($(this).data('icon'), '');
			closeIconModal();
		});

		$('#abmm-icon-search').on('input', function () {
			var query = String($(this).val() || '').toLowerCase().trim();
			var shown = 0;
			$('#abmm-icon-grid .abmm-icon-option').each(function () {
				var text = (String($(this).attr('title') || '') + ' ' + String($(this).data('icon') || '')).toLowerCase();
				var match = !query || text.indexOf(query) !== -1;
				$(this).prop('hidden', !match);
				shown += match ? 1 : 0;
			});
			$('#abmm-icon-empty').prop('hidden', shown > 0);
		});

		$('.abmm-modal__close, .abmm-modal__backdrop').on('click', closeIconModal);

		$('.abmm-upload-icon').on('click', function () {
			var frame = wp.media({
				title: S.uploadIcon,
				button: { text: __('Use icon', 'ashbi-mega-menu') },
				multiple: false,
			});
			frame.on('select', function () {
				var att = frame.state().get('selection').first().toJSON();
				applyIcon('', att.url);
				closeIconModal();
			});
			frame.open();
		});

		$('.abmm-clear-icon').on('click', function () {
			applyIcon('link', '');
			closeIconModal();
		});

		$('#abmm-icon-appearance').on('input change', '.abmm-icon-advanced-field', function () {
			var target = iconTargetObject(state.iconTarget);
			if (!target) return;
			if ($(this).data('icon-field') === 'icon_size') {
				target.icon_size = parseInt($(this).val(), 10) || 0;
			} else {
				applyIconAdvancedField(target, $(this));
			}
			refreshIconTile(state.iconTarget);
			renderPreview();
		});

		$('#abmm-icon-appearance').on('click', '.abmm-reset-icon-style', function () {
			var target = iconTargetObject(state.iconTarget);
			if (!target) return;
			resetIconStyle(target);
			renderIconAppearance();
			refreshIconTile(state.iconTarget);
			renderPreview();
			setStatus(__('Icon style reset to the menu style.', 'ashbi-mega-menu'), false);
		});
	}

	function openIconPicker(target, opener) {
		state.iconTarget = target;
		$('#abmm-icon-search').val('').trigger('input');
		$('#abmm-icon-appearance').prop('open', false);
		renderIconAppearance();
		openBuilderModal('#abmm-icon-modal', opener || document.activeElement, '#abmm-icon-search');
	}

	function closeIconModal() {
		closeBuilderModal('#abmm-icon-modal');
		state.iconTarget = null;
	}

	function applyIcon(key, url) {
		var t = state.iconTarget;
		var target = iconTargetObject(t);
		if (!target) return;
		target.icon = key;
		target.icon_url = url;
		if (!refreshIconTile(t)) {
			if (t.type === 'cat') renderCatList();
			else if (t.type === 'feature-link') renderFeaturesLinkList();
			else renderCatDetail();
		}
		renderPreview();
	}

	function saveMenu() {
		if (state.isSaving) return;
		if (state.loadFailed || state.draftConflict) {
			state.exitAfterSave = false;
			return;
		}
		syncSettingsFromForm();
		var payload = JSON.stringify(getMenu());
		var saveSucceeded = false;
		state.isSaving = true;
		updateSaveState('saving', S.savingState);
		var $btn = $('.abmm-save-menu').prop('disabled', true);
		$.post(abmmAdmin.ajaxUrl, {
			action: 'abmm_save_menu',
			nonce: abmmAdmin.nonce,
			menu_id: state.menuId,
			menu_data: payload,
			base_revision: state.serverRevision,
		})
			.done(function (res) {
				if (res && res.success) {
					saveSucceeded = true;
					state.savedSnapshot = payload;
					state.serverRevision = (res.data && res.data.revision) || state.serverRevision;
					state.trackingChanges = true;
					if (res.data && res.data.sample === false) $('.abmm-sample-warning').remove();
					var cacheCleared = res.data ? res.data.cache_cleared : null;
					state.cacheNote = cacheCleared === true ? S.cacheCleared : cacheCleared === false ? S.cacheFailed : '';
					updateSaveState('saved', S.savedState);
				} else {
					updateSaveState('failed', responseMessage(res, S.saveError));
				}
			})
			.fail(function (xhr) {
				var message = requestErrorMessage(xhr, S.saveError);
				if (xhr && xhr.responseJSON && xhr.responseJSON.data && xhr.responseJSON.data.conflict) {
					message = S.conflictError;
					state.draftConflict = true;
					state.saveConflict = true;
					persistLocalDraft(); checkLocalDraft();
				}
				updateSaveState('failed', message);
				persistLocalDraft();
			})
			.always(function () {
				state.isSaving = false;
				$btn.prop('disabled', state.draftConflict);
				if (saveSucceeded) {
					markDirtyState();
					var dirty = hasUnsavedChanges();
					if (dirty) persistLocalDraft();
					else removeLocalDraft(state.writtenDraft);
					renderReadiness();
					if (!dirty && state.exitAfterSave && state.pendingExitUrl) window.location = state.pendingExitUrl;
				}
				// A failed save stays here, with its error and Retry showing.
				state.exitAfterSave = false;
			});
	}

	function esc(str) {
		if (str == null) return '';
		return String(str)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	}

	$(function () {
		if ($('#abmm-builder').length) {
			initBuilder();
		} else {
			initListPage();
		}
	});
})(jQuery);
