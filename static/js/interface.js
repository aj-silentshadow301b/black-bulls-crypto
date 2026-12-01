document.addEventListener('DOMContentLoaded', () => {
    const tabs = [...document.querySelectorAll('[data-chapter-filter]')];
    const cards = [...document.querySelectorAll('[data-chapter-status]')];
    const search = document.getElementById('chapter-search');
    let filter = 'all';
    function applyFilters() {
        const term = (search?.value || '').trim().toLowerCase();
        let count = 0;
        for (const card of cards) {
            const status = card.dataset.chapterStatus;
            const matchStatus = filter === 'all' || (filter === 'available' ? status !== 'sealed' : status === 'solved');
            card.hidden = !(matchStatus && card.dataset.chapterSearch.includes(term));
            if (!card.hidden) count++;
        }
        document.getElementById('chapter-empty-state').hidden = count !== 0;
        document.getElementById('chapter-result-count').textContent = `${count} ${count === 1 ? 'chapter' : 'chapters'} in your Grimoire`;
    }
    for (const tab of tabs) tab.addEventListener('click', () => {
        filter = tab.dataset.chapterFilter;
        for (const other of tabs) {
            const selected = other === tab;
            other.classList.toggle('selected', selected);
            other.setAttribute('aria-pressed', String(selected));
        }
        applyFilters();
    });
    search?.addEventListener('input', applyFilters);
});
