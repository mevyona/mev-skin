// "Jump to selected item" button floating over a scrolling list of cards (shared by the menu pages).

const JUMP_ARROW = '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';

/**
 * Adds the button to a scrolling list and keeps it in step with scrolling, re-renders, selection and resizing.
 * The list must be a child of a positioned panel.
 * @param {HTMLElement} list scroll container of the cards
 */
function setupJumpToSelected(list) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'jump-selected';
    button.innerHTML = JUMP_ARROW;
    button.dataset.i18nTip = 'jump_selected'; // translated by applyTexts() where the page has it
    button.dataset.tip = 'Revenir à l’article sélectionné';
    list.parentElement.appendChild(button);

    let jumpTarget = null;
    let updateQueued = false;

    // Shows the button when no selected card is at least half visible, pointing to the nearest one.
    function updateJumpButton() {
        updateQueued = false;
        jumpTarget = null;
        const listRect = list.getBoundingClientRect();
        const listCenter = listRect.top + listRect.height / 2;
        let targetOffset = 0;
        const selectedCards = listRect.height ? list.querySelectorAll('.card.selected, .tile.selected') : [];
        for (const card of selectedCards) {
            const rect = card.getBoundingClientRect();
            const visibleHeight = Math.min(rect.bottom, listRect.bottom) - Math.max(rect.top, listRect.top);
            if (visibleHeight >= rect.height / 2) { jumpTarget = null; break; }
            const offset = rect.top + rect.height / 2 - listCenter;
            if (!jumpTarget || Math.abs(offset) < Math.abs(targetOffset)) { jumpTarget = card; targetOffset = offset; }
        }
        button.classList.toggle('visible', !!jumpTarget);
        if (!jumpTarget) return;
        const isBelow = targetOffset > 0;
        button.classList.toggle('below', isBelow);
        // Bottom edge when the selection is below, top edge when it is above. clientWidth excludes the scrollbar.
        button.style.left = `${list.offsetLeft + list.clientWidth / 2}px`;
        button.style.top = `${list.offsetTop + (isBelow ? list.clientHeight - 8 : 8)}px`;
    }

    function queueUpdate() {
        if (updateQueued) return;
        updateQueued = true;
        requestAnimationFrame(updateJumpButton);
    }

    button.addEventListener('mousedown', (e) => e.preventDefault()); // keeps the keyboard focus where it is
    // The wheel over the button scrolls the list underneath.
    button.addEventListener('wheel', (e) => list.scrollBy({ top: e.deltaY }), { passive: true });
    button.addEventListener('click', () => {
        if (!jumpTarget) return;
        const listRect = list.getBoundingClientRect(), rect = jumpTarget.getBoundingClientRect();
        const offset = rect.top + rect.height / 2 - (listRect.top + listRect.height / 2);
        // Scrolls the list only, never its ancestors (unlike scrollIntoView).
        list.scrollTo({ top: list.scrollTop + offset, behavior: 'smooth' });
    });

    list.addEventListener('scroll', queueUpdate, { passive: true });
    new MutationObserver(queueUpdate).observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    const resizeObserver = new ResizeObserver(queueUpdate);
    resizeObserver.observe(list);
    if (list.firstElementChild) resizeObserver.observe(list.firstElementChild);
}
