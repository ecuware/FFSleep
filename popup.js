document.addEventListener('DOMContentLoaded', () => {
    const tabList = document.getElementById('tab-list');
    const sleepAllBtn = document.getElementById('sleep-all');
    const totalCountSpan = document.getElementById('total-count');
    const sleepingCountSpan = document.getElementById('sleeping-count');
    const searchInput = document.getElementById('tab-search');
    const openSettingsBtn = document.getElementById('open-settings');

    const api = (typeof browser !== 'undefined') ? browser : chrome;

    let allTabs = [];
    let settings = null;

    async function loadTabsAndSettings() {
        try {
            const data = await api.storage.local.get('settings');
            settings = data.settings;
            allTabs = await api.tabs.query({ currentWindow: true });
            filterAndRender();
        } catch (error) {
            console.error("Error loading tabs/settings:", error);
        }
    }

    function filterAndRender() {
        const query = searchInput.value.toLowerCase().trim();
        const filtered = allTabs.filter(t =>
            (t.title && t.title.toLowerCase().includes(query)) ||
            (t.url && t.url.toLowerCase().includes(query))
        );

        // Tab Grouping Enhancement: Group by Domain
        renderTabsGrouped(filtered);
        updateStats(allTabs);
    }

    function updateStats(tabs) {
        const total = tabs.length;
        const sleeping = tabs.filter(t => t.discarded).length;

        if (totalCountSpan) totalCountSpan.textContent = total;
        if (sleepingCountSpan) sleepingCountSpan.textContent = sleeping;
    }

    function getDomain(urlStr) {
        try {
            const url = new URL(urlStr);
            return url.hostname.replace('www.', '');
        } catch (e) {
            return 'Other';
        }
    }

    function renderTabsGrouped(tabs) {
        tabList.innerHTML = '';

        if (tabs.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            empty.textContent = 'No tabs found.';
            tabList.appendChild(empty);
            return;
        }

        // Grouping logic
        const groups = {};
        tabs.forEach(tab => {
            const domain = getDomain(tab.url);
            if (!groups[domain]) groups[domain] = [];
            groups[domain].push(tab);
        });

        // Sort domains: active ones first or alphabetical
        const domains = Object.keys(groups).sort();

        domains.forEach(domain => {
            // Group Header (Small domain label if more than 1 tab or search is active)
            if (tabs.length > 3) {
                const header = document.createElement('div');
                header.className = 'domain-header';
                header.textContent = domain;
                tabList.appendChild(header);
            }

            groups[domain].forEach(tab => {
                const li = createTabElement(tab);
                tabList.appendChild(li);
            });
        });
    }

    function createTabElement(tab) {
        const li = document.createElement('li');
        li.className = 'tab-item' + (tab.discarded ? ' sleeping' : '') + (tab.active ? ' active-tab' : '');

        const isWhitelisted = settings && settings.whitelist.some(d => tab.url.includes(d));
        if (isWhitelisted) li.classList.add('whitelisted');

        const infoDiv = document.createElement('div');
        infoDiv.className = 'tab-info';

        const favIcon = document.createElement('img');
        favIcon.className = 'tab-favicon';
        favIcon.src = tab.favIconUrl || 'icons/icon.svg';

        const textGroup = document.createElement('div');
        textGroup.className = 'text-group';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'tab-title';
        titleSpan.textContent = tab.title || 'Untitled Tab';
        titleSpan.title = tab.title;

        const domainSpan = document.createElement('span');
        domainSpan.className = 'tab-domain';
        domainSpan.textContent = getDomain(tab.url) + (isWhitelisted ? ' (Whitelisted)' : '');

        textGroup.appendChild(titleSpan);
        textGroup.appendChild(domainSpan);

        infoDiv.appendChild(favIcon);
        infoDiv.appendChild(textGroup);

        const actionBtn = document.createElement('button');
        actionBtn.className = 'tab-status-icon';

        if (isWhitelisted) {
            actionBtn.innerHTML = '🛡️';
            actionBtn.title = 'Whitelisted (Will not auto-sleep)';
            actionBtn.disabled = true;
            actionBtn.style.cursor = 'default';
        } else {
            actionBtn.innerHTML = tab.discarded ? '💤' : '🌙';
            actionBtn.title = tab.discarded ? 'Wake Up' : 'Sleep';
            actionBtn.onclick = (e) => {
                e.stopPropagation();
                if (tab.discarded) {
                    api.tabs.update(tab.id, { active: true });
                } else {
                    if (tab.active) return;
                    api.tabs.discard(tab.id).then(() => {
                        loadTabsAndSettings();
                    });
                }
            };
        }

        li.onclick = () => {
            api.tabs.update(tab.id, { active: true });
        };

        li.appendChild(infoDiv);
        li.appendChild(actionBtn);
        return li;
    }

    searchInput.addEventListener('input', filterAndRender);

    sleepAllBtn.addEventListener('click', async () => {
        // Sleep all except: active, discarded, whitelisted
        const tabsToSleep = allTabs.filter(t => {
            const isWhitelisted = settings && settings.whitelist.some(d => t.url.includes(d));
            return !t.active && !t.discarded && !isWhitelisted;
        });

        const ids = tabsToSleep.map(t => t.id);
        if (ids.length > 0) {
            await api.tabs.discard(ids);

            // Log memory saved (approx 75MB per tab)
            if (settings) {
                settings.totalMemorySavedMB += (ids.length * 75);
                await api.storage.local.set({ settings });
            }

            loadTabsAndSettings();
        }
    });

    openSettingsBtn.addEventListener('click', () => {
        api.runtime.openOptionsPage();
    });

    // Event listeners for external updates
    api.tabs.onUpdated.addListener((id, change) => {
        if (change.status === 'complete' || change.discarded !== undefined) loadTabsAndSettings();
    });
    api.tabs.onActivated.addListener(loadTabsAndSettings);

    loadTabsAndSettings();
});
