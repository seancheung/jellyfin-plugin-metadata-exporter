(() => {
    'use strict';
    if (window.MetadataExporter) return;

    // Jellyfin Web resolves the user's display preference (including Auto) on <html>.
    const en = {
        library: 'Library', type: 'Media type', filter: 'Filter', artwork: 'Images',
        format: 'NFO format', intro: 'Select items to download their metadata and images as a ZIP file.',
        settings: 'Export options', chosen: n => n + ' selected',
        title: 'Metadata Exporter', menu: 'Export metadata', close: 'Close',
        kinds: { Movie: 'Movies', Series: 'Series', Season: 'Seasons', Episode: 'Episodes' },
        art: { Primary: 'Poster', Backdrop: 'Backdrop', Thumb: 'Landscape', Logo: 'Logo',
            Banner: 'Banner', Disc: 'Disc', Art: 'Clear art' },
        full: 'Full metadata', minimal: 'IDs, date added and language preferences',
        ids: 'IMDb / TMDb IDs only', none: 'No NFO', folder: 'Include item folder',
        download: 'Download ZIP', select: 'Select at least one item.', packing: 'Creating ZIP…',
        started: 'Download started.', empty: 'Select an NFO mode or at least one image type.',
        origin: 'Open Jellyfin Web on this server to export metadata.',
        failed: status => 'Export request failed (HTTP ' + status + '). Check your permissions and the server logs.',
        noMetadata: name => 'No metadata for “' + name + '” in this mode.',
        noArtwork: name => 'No selected images available for “' + name + '”.',
        libraries: 'All libraries', placeholder: 'Title, IMDb ID or tmdb:123', search: 'Search',
        all: 'All on this page', missingNfo: 'Missing local NFO', missingPoster: 'Missing local poster',
        toggle: 'Select all', clear: 'Clear', prev: 'Previous', next: 'Next', loading: 'Loading…',
        page: (n, total) => 'Page ' + n + ' · ' + total + (total === 1 ? ' item' : ' items'),
        noNfo: 'Missing NFO', noPoster: 'Missing poster', noMatches: 'No matching items on this page.'
    };
    const zh = {
        library: '媒体库', type: '媒体类型', filter: '筛选', artwork: '图片',
        format: 'NFO 格式', intro: '选择要导出的条目，将元数据和图片打包为 ZIP 下载。',
        settings: '导出选项', chosen: n => '已选 ' + n + ' 项',
        title: '元数据导出', menu: '导出元数据 ZIP', close: '关闭',
        kinds: { Movie: '电影', Series: '剧集', Season: '季', Episode: '单集' },
        art: { Primary: '海报', Backdrop: '背景', Thumb: '横版图', Logo: '标志',
            Banner: '横幅', Disc: '光盘', Art: '透明艺术图' },
        full: '完整元数据', minimal: 'ID、加入时间和语言偏好',
        ids: '仅 IMDb / TMDb ID', none: '不导出 NFO', folder: '包含条目文件夹',
        download: '下载 ZIP', select: '请至少选择一个条目。', packing: '正在打包…',
        started: '已发起下载。', empty: '请选择 NFO 导出模式或至少一种图片。',
        origin: '请从当前 Jellyfin 服务器的 Web 界面导出。',
        failed: status => '请求失败（HTTP ' + status + '），请检查管理员权限和服务日志。',
        noMetadata: name => '《' + name + '》没有可用于此模式的元数据。',
        noArtwork: name => '《' + name + '》没有所选类型的图片。',
        libraries: '全部媒体库', placeholder: '名称、IMDb ID 或 tmdb:123', search: '搜索',
        all: '当前页全部', missingNfo: '缺少本地 NFO', missingPoster: '缺少本地海报',
        toggle: '全选', clear: '取消全选', prev: '上一页', next: '下一页', loading: '读取中…',
        page: (n, total) => '第 ' + n + ' 页，共 ' + total + ' 项',
        noNfo: '缺 NFO', noPoster: '缺海报', noMatches: '本页没有符合条件的条目。'
    };
    const strings = () => /^zh(?:[-_]|$)/i.test(document.documentElement.lang) ? zh : en;
    const idKey = id => id.replaceAll('-', '').toLowerCase();
    // Use the Web client's controls and theme. Only the layout is plugin-specific.
    const style = document.createElement('style');
    style.textContent = `
        .mde-root { padding-bottom: 2em; }
        .mde-filters, .mde-art { display: grid; gap: .9em 1.1em; grid-template-columns: repeat(auto-fit,minmax(min(12em,100%),1fr)); }
        .mde-art { grid-template-columns: repeat(auto-fit,minmax(min(9.5em,100%),1fr)); margin: 1em 0 1.8em; }
        .mde-art .checkboxContainer, .mde-filters .selectContainer { margin: 0; min-width: 0; }
        .mde-search, .mde-tools, .mde-header { display: flex; align-items: center; gap: .5em; }
        .mde-search { align-items: end; margin: 1.3em 0 1em; }
        .mde-search .inputContainer { flex: 1; min-width: 0; margin: 0; }
        .mde-search .emby-input { min-height: 3.1em; }
        .mde-search button, .mde-tools button { margin: 0; }
        .mde-tools { flex-wrap: wrap; margin: 1em 0 .75em; }
        .mde-tools [data-page] { margin-inline-end: auto; }
        .mde-list { max-height: min(36vh,22em); overflow: auto; overscroll-behavior: contain; }
        .mde-row { display: flex; align-items: center; gap: .75em; padding: .6em .1em; }
        .mde-row label { flex: 1; min-width: 0; overflow-wrap: anywhere; }
        .mde-row small { text-align: end; max-width: 40%; }
        .mde-count { display: block; margin-top: .65em; }
        .mde-notice:not(:empty) { margin-top: .8em; overflow-wrap: anywhere; }
        dialog.mde-dialog { position: fixed; inset: 0; margin: auto; padding: 1.4em 1.6em;
            box-sizing: border-box; width: min(36em,94vw); height: fit-content; max-height: 90vh;
            overflow: auto; border: none; color: inherit; }
        .mde-dialog::backdrop { background: rgba(0,0,0,.62); }
        .mde-header { margin-bottom: 1.3em; }
        .mde-header h2 { margin: 0; flex: 1; overflow-wrap: anywhere; }
        @media (max-width: 35em) {
            .mde-tools [data-page] { width: 100%; }
            .mde-tools button { flex: 1; padding-inline: .4em; min-width: 0; }
            .mde-art { grid-template-columns: 1fr 1fr; gap: .9em .3em; }
            dialog.mde-dialog { padding: 1.2em; }
        }`;
    document.head.appendChild(style);

    function select(id, attr, label, values) {
        return `<div class="selectContainer">
            <select is="emby-select" id="mde-${id}" data-${attr} label="${label}" aria-label="${label}">
                ${Object.entries(values).map(([key, value]) => `<option value="${key}">${value}</option>`).join('')}
            </select></div>`;
    }

    function checkbox(attrs, label) {
        return `<div class="checkboxContainer"><label>
            <input is="emby-checkbox" type="checkbox" ${attrs} checked><span>${label}</span>
            </label></div>`;
    }

    function options(t, prefix) {
        return select(prefix + '-mode', 'mode', t.format, { full: t.full, minimal: t.minimal, ids: t.ids, none: t.none })
            + checkbox('data-folder', t.folder)
            + `<h3 class="sectionTitle">${t.artwork}</h3><div class="mde-art">
            ${Object.entries(t.art).map(([key, label]) => checkbox('data-image value="' + key + '"', label)).join('')}
            </div>
            <button is="emby-button" type="button" class="raised button-submit block" data-download>
                <span>${t.download}</span></button>
            <div class="mde-notice fieldDescription" role="status" data-notice></div>`;
    }

    async function post(route, data) {
        const client = window.ApiClient;
        const url = new URL(client.getUrl('MetadataExporter/' + route), location.href);
        if (url.origin !== location.origin) throw new Error(strings().origin);
        const response = await fetch(url, {
            method: 'POST', redirect: 'error',
            headers: { 'Content-Type': 'application/json',
                Authorization: 'MediaBrowser Token="' + client.accessToken() + '"' },
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const t = strings();
            if (response.status === 400 && route === 'zip') {
                const error = await response.json().catch(() => null);
                if (error?.Code === 'NoArtwork') throw new Error(t.noArtwork(error.ItemName));
                if (error?.Code === 'NoMetadata') throw new Error(t.noMetadata(error.ItemName));
                throw new Error(t.empty);
            }
            throw new Error(t.failed(response.status));
        }
        return response;
    }

    function configure(root, selection) {
        const button = root.querySelector('[data-download]');
        const notice = root.querySelector('[data-notice]');
        button.onclick = async () => {
            const t = strings();
            const ids = selection();
            if (!ids.length) { notice.textContent = t.select; return; }
            button.disabled = true;
            notice.textContent = t.packing;
            try {
                const response = await post('zip', { ids,
                    mode: root.querySelector('[data-mode]').value,
                    folder: root.querySelector('[data-folder]').checked,
                    images: Array.from(root.querySelectorAll('[data-image]:checked'), el => el.value)
                });
                const header = response.headers.get('Content-Disposition') || '';
                const name = header.match(/filename\*=UTF-8''([^;]+)/i);
                const a = document.createElement('a');
                a.href = URL.createObjectURL(await response.blob());
                a.download = name ? decodeURIComponent(name[1]) : 'metadata.zip';
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 60000);
                notice.textContent = t.started;
            } catch (e) { notice.textContent = e.message; }
            finally { button.disabled = false; }
        };
    }

    async function mount(root) {
        const t = strings();
        if (root.dataset.ready === t.title) return;
        root.dataset.ready = t.title;
        root.parentElement.querySelector('[data-mde-title]').textContent = t.title;
        root.innerHTML = `<p class="verticalSection">${t.intro}</p>
                <div class="mde-filters">
                    ${select('library', 'lib', t.library, { '': t.libraries })}
                    ${select('type', 'type', t.type, t.kinds)}
                    ${select('filter', 'filter', t.filter, { '': t.all, nfo: t.missingNfo, poster: t.missingPoster })}
                </div>
                <div class="mde-search">
                    <div class="inputContainer">
                        <input is="emby-input" id="mde-query" type="search" label="${t.search}" placeholder="${t.placeholder}">
                    </div>
                    <button is="emby-button" type="submit" class="raised"><span>${t.search}</span></button>
                </div>
            <div class="mde-tools">
                <span data-page class="secondaryText"></span>
                <button is="emby-button" type="button" data-all class="raised"><span>${t.toggle}</span></button>
                <button is="emby-button" type="button" data-prev class="raised"><span>${t.prev}</span></button>
                <button is="emby-button" type="button" data-next class="raised"><span>${t.next}</span></button>
            </div>
            <div data-list class="mde-list"></div>
            <span class="mde-count secondaryText" data-count></span>
            <h2 class="sectionTitle">${t.settings}</h2>` + options(t, 'page');
        const find = selector => root.querySelector(selector);
        const list = find('[data-list]');
        const selected = () => Array.from(list.querySelectorAll('input:checked'), input => input.value);
        function count() {
            const size = selected().length;
            find('[data-count]').textContent = t.chosen(size);
            find('[data-all] span').textContent = size && !list.querySelector('input:not(:checked)') ? t.clear : t.toggle;
        }
        list.addEventListener('change', count);
        configure(root, selected);
        const client = window.ApiClient;
        let start = 0, seq = 0;
        const limit = 50;
        async function load(offset = 0) {
            const token = ++seq;
            start = offset;
            list.textContent = t.loading;
            count();
            find('[data-notice]').textContent = '';
            const term = find('input[type=search]').value.trim();
            const query = { Recursive: true, IncludeItemTypes: find('[data-type]').value,
                SortBy: 'DateCreated', SortOrder: 'Descending', StartIndex: start, Limit: limit,
                EnableImages: false, EnableUserData: false, Fields: 'ProviderIds' };
            if (find('[data-lib]').value) query.ParentId = find('[data-lib]').value;
            try {
                let page;
                if (/^(tt|tmdb:)\d{1,20}$/i.test(term)) {
                    const ids = await (await post('lookup', term)).json();
                    if (ids.length) query.Ids = ids.join(',');
                    else page = { Items: [], TotalRecordCount: 0 };
                } else if (term) query.SearchTerm = term;
                page ??= await client.getItems(client.getCurrentUserId(), query);
                const status = await (await post('status', page.Items.map(i => i.Id))).json();
                if (token !== seq) return;
                const map = new Map(status.map(s => [idKey(s.Id), s]));
                list.replaceChildren();
                find('[data-page]').textContent = t.page(1 + start / limit, page.TotalRecordCount);
                find('[data-prev]').disabled = start === 0;
                find('[data-next]').disabled = start + limit >= page.TotalRecordCount;
                for (const item of page.Items) {
                    const s = map.get(idKey(item.Id));
                    if (!s) continue;
                    const poster = s.LocalImages.includes('Primary');
                    if (find('[data-filter]').value === 'nfo' && s.HasNfo ||
                        find('[data-filter]').value === 'poster' && poster) continue;
                    const row = document.createElement('div');
                    row.className = 'mde-row listItem-border';
                    row.innerHTML = '<label><input is="emby-checkbox" type="checkbox"><span></span></label><small class="secondaryText"></small>';
                    row.querySelector('input').value = item.Id;
                    row.querySelector('span').textContent = [item.SeriesName, item.Name, item.ProductionYear].filter(Boolean).join(' · ');
                    row.querySelector('small').textContent = [s.HasNfo ? 'NFO ✓' : t.noNfo, poster ? t.art.Primary + ' ✓' : t.noPoster].join(' · ');
                    list.append(row);
                }
                if (!list.children.length) list.textContent = t.noMatches;
            } catch (e) { if (token === seq) list.textContent = e.message; }
        }
        root.onsubmit = e => { e.preventDefault(); load(); };
        for (const el of root.querySelectorAll('.mde-filters select')) el.onchange = () => load();
        find('[data-prev]').onclick = () => load(Math.max(0, start - limit));
        find('[data-next]').onclick = () => load(start + limit);
        find('[data-all]').onclick = () => {
            const value = !!list.querySelector('input:not(:checked)');
            for (const el of list.querySelectorAll('input')) el.checked = value;
            count();
        };
        try {
            const views = await client.getUserViews();
            for (const lib of views.Items) find('[data-lib]').add(new Option(lib.Name, lib.Id));
        } catch { /* Library selection is optional. */ }
        await load();
    }

    function open(item) {
        const t = strings();
        const dlg = document.createElement('dialog');
        dlg.className = 'dialog mde-dialog';
        dlg.setAttribute('aria-labelledby', 'mde-item');
        dlg.innerHTML = `<div class="mde-header"><h2 class="sectionTitle" id="mde-item"></h2>
            <button is="paper-icon-button-light" type="button" class="paper-icon-button-light" aria-label="${t.close}">
            <span class="material-icons close" aria-hidden="true"></span></button></div>` + options(t, 'dialog');
        dlg.querySelector('h2').textContent = item.Name;
        dlg.querySelector('button').onclick = () => dlg.close();
        dlg.onclose = () => dlg.remove();
        configure(dlg, () => [item.Id]);
        document.body.append(dlg);
        dlg.showModal();
    }

    function attachMenu(e) {
        if (!e.target.closest?.('.btnMoreCommands') || !window.ApiClient) return;
        const hash = location.hash;
        const id = new URLSearchParams(hash.split('?')[1]).get('id');
        if (!id) return;
        const client = window.ApiClient;
        const before = new Set(document.querySelectorAll('.actionSheetContent'));
        const expires = Date.now() + 3500;
        Promise.all([client.getCurrentUser(), client.getItem(client.getCurrentUserId(), id)])
            .then(([user, item]) => {
                if (!user.Policy?.IsAdministrator || !Object.hasOwn(en.kinds, item.Type)) return;
                function insert() {
                    if (location.hash !== hash || Date.now() > expires) return;
                    const menu = Array.from(document.querySelectorAll('.actionSheetContent')).find(m => !before.has(m));
                    const example = menu?.querySelector('.actionSheetMenuItem');
                    if (!example) { setTimeout(insert, 50); return; }
                    if (menu.querySelector('[data-mde]')) return;
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = example.className;
                    button.dataset.mde = 'zip';
                    button.dataset.id = 'metadataExporter';
                    button.innerHTML = '<span class="actionsheetMenuItemIcon listItemIcon listItemIcon-transparent material-icons file_download" aria-hidden="true"></span><span class="listItemBody">' + strings().menu + '</span>';
                    button.onclick = () => setTimeout(() => open(item), 200);
                    example.parentElement.appendChild(button);
                }
                insert();
            }).catch(() => {});
    }
    window.MetadataExporter = { mount };
    if (document.currentScript?.hasAttribute('defer')) document.addEventListener('click', attachMenu, true);
})();
