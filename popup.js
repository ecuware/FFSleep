document.addEventListener('DOMContentLoaded', () => {
    const tabList = document.getElementById('tab-list');
    const sleepAllBtn = document.getElementById('sleep-all');
    const totalCountSpan = document.getElementById('total-count');
    const sleepingCountSpan = document.getElementById('sleeping-count');
    const searchInput = document.getElementById('tab-search');

    // Firefox supports 'browser' namespace for Promises.
    const api = (typeof browser !== 'undefined') ? browser : chrome;

    let allTabs = [];

    async function loadTabs() {
        try {
            allTabs = await api.tabs.query({ currentWindow: true });
            filterAndRender();
        } catch (error) {
            console.error("Error loading tabs:", error);
        }
    }

    function filterAndRender() {
        const query = searchInput.value.toLowerCase().trim();
        const filtered = allTabs.filter(t =>
            (t.title && t.title.toLowerCase().includes(query)) ||
            (t.url && t.url.toLowerCase().includes(query))
        );
        renderTabs(filtered);
        updateStats(allTabs);
    }

    function updateStats(tabs) {
        const total = tabs.length;
        const sleeping = tabs.filter(t => t.discarded).length;

        if (totalCountSpan) totalCountSpan.textContent = total;
        if (sleepingCountSpan) sleepingCountSpan.textContent = sleeping;
    }

    function renderTabs(tabs) {
        tabList.innerHTML = '';

        if (tabs.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            empty.textContent = 'No tabs found.';
            tabList.appendChild(empty);
            return;
        }

        tabs.forEach(tab => {
            const li = document.createElement('li');
            li.className = 'tab-item' + (tab.discarded ? ' sleeping' : '') + (tab.active ? ' active-tab' : '');

            // Layout: [Favicon] [Title + Domain] [Action Icon]

            const infoDiv = document.createElement('div');
            infoDiv.className = 'tab-info';

            // Favicon
            const favIcon = document.createElement('img');
            favIcon.className = 'tab-favicon';
            if (tab.favIconUrl) {
                favIcon.src = tab.favIconUrl;
            } else {
                favIcon.src = 'icons/icon.svg';
            }

            // Text Group
            const textGroup = document.createElement('div');
            textGroup.className = 'text-group';

            // Title
            const titleSpan = document.createElement('span');
            titleSpan.className = 'tab-title';
            titleSpan.textContent = tab.title || 'Adsız Sekme';
            titleSpan.title = tab.title;

            // Domain
            const domainSpan = document.createElement('span');
            domainSpan.className = 'tab-domain';
            try {
                const url = new URL(tab.url);
                domainSpan.textContent = url.hostname.replace('www.', '');
            } catch (e) {
                // Ignore invalid URLs
            }

            textGroup.appendChild(titleSpan);
            textGroup.appendChild(domainSpan);

            infoDiv.appendChild(favIcon);
            infoDiv.appendChild(textGroup);

            // Action Button
            const actionBtn = document.createElement('button');
            actionBtn.className = 'tab-status-icon';
            actionBtn.title = tab.discarded ? 'Wake Up' : 'Sleep';
            // Use emoji or SVG. Let's use simple text/emoji for reliability, styled via CSS
            actionBtn.innerHTML = tab.discarded ? '💤' : '🌙';

            actionBtn.onclick = (e) => {
                e.stopPropagation();
                if (tab.discarded) {
                    api.tabs.update(tab.id, { active: true });
                } else {
                    if (tab.active) return;
                    api.tabs.discard(tab.id).then(() => {
                        loadTabs();
                    });
                }
            };

            li.onclick = () => {
                api.tabs.update(tab.id, { active: true });
            };

            li.appendChild(infoDiv);
            li.appendChild(actionBtn);
            tabList.appendChild(li);
        });
    }

    searchInput.addEventListener('input', () => {
        filterAndRender();
    });

    sleepAllBtn.addEventListener('click', async () => {
        // Sleep all except active
        const tabsToSleep = allTabs.filter(t => !t.active && !t.discarded);
        const ids = tabsToSleep.map(t => t.id);

        if (ids.length > 0) {
            await api.tabs.discard(ids);
            loadTabs();
        }
    });

    if (api.tabs.onUpdated) {
        api.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
            if (changeInfo.status === 'complete' || changeInfo.discarded !== undefined) {
                loadTabs();
            }
        });
    }

    if (api.tabs.onActivated) {
        api.tabs.onActivated.addListener(() => {
            loadTabs();
        });
    }

    loadTabs();
});
