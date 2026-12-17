"use strict";

const fs = require('node:fs');
const renderDaily = require('../lib/daily');
const path = require('node:path');
const {createHash} = require('node:crypto');
// Content versions change only when the shipped bytes change.
hexo.extend.helper.register('notebook_versioned_asset', url => {
  const file = path.join(hexo.theme_dir, 'source', url);
  const version = createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
  return `${url}?v=${version}`;
});
const icon = name => {
  const paths = {
    blossom: '<path fill="currentColor" stroke="none" d="M12 11C-1 -2 25 -2 12 11M13 12C26 -1 26 25 13 12M12 13C25 26 -1 26 12 13M11 12C-2 25 -2 -1 11 12"/>',
    gallery: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    list: '<path d="M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12"/>',
    grid: '<circle cx="5" cy="5" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="19" cy="5" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="19" r="1"/><circle cx="12" cy="19" r="1"/><circle cx="19" cy="19" r="1"/>',
    camera: '<path d="M3 6h5l2-3h4l2 3h5v15H3Z"/><circle cx="12" cy="13" r="4"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>',
    trophy: '<path d="M7 3h10v7a5 5 0 0 1-10 0Zm5 12v5m-4 1h8M7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4"/>',
    medal: '<circle cx="12" cy="9" r="6"/><circle cx="12" cy="9" r="3"/><path d="m8 14-3 7 6-2m5-5 3 7-6-2"/>',
    layers: '<path d="m2 7 10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
    file: '<path d="M5 2h9l5 5v15H5Zm9 0v6h5M8 12h8M8 16h8M8 19h5"/>',
    user: '<circle cx="12" cy="6" r="4"/><path d="M4 22v-4a8 8 0 0 1 16 0v4Z"/>',
    folder: '<path d="M2 5h7l3 3h10v13H2Z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="1"/><path d="m2 5 10 8L22 5"/>',
    code: '<path d="m7 5-6 7 6 7m10-14 6 7-6 7M14 3l-4 18"/>',
    route: '<circle cx="5" cy="19" r="3"/><circle cx="12" cy="5" r="3"/><circle cx="20" cy="15" r="3"/><path d="m6 16 5-8m4-1 4 5M8 19h9"/>',
    box: '<path d="m2 7 10-5 10 5v12l-10 4-10-4Zm0 0 10 5 10-5M12 12v11M7 4l10 5"/>',
    robot: '<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 7V3m-10 8v5m20-5v5M8 20v3m8-3v3"/><circle cx="8" cy="12" r="1"/><circle cx="16" cy="12" r="1"/><path d="M9 16h6"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5"/>',
    arrow: '<path d="M6 18 18 6M8 6h10v10"/>',
    check: '<rect x="9" y="9" width="6" height="6"/><path d="m5 12 4 4L19 6"/>',
    play: '<path d="m7 3 15 9-15 9Z" fill="currentColor" stroke-linejoin="round"/>'
  };
  return `<svg class="field-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.file}</svg>`;
};

const esc = value => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const array = value => value?.toArray ? value.toArray() : Array.isArray(value) ? value : [];
const names = value => array(value).map(item => item.name || item);
const covers = new Map(['pharmacy-robots','ruikang-competition','yolov5-vision','iscc-plc','ai-robot-tuning'].map(id => [`/img/covers/${id}.${id === 'iscc-plc' ? 'png' : 'webp'}`, `/img/covers/notebook/${id}.webp`]));
covers.set('/img/covers/pharmacy-robots.webp', '/img/covers/notebook/20261105/pharmacy-dual-robots.webp');
covers.set('/img/covers/yolov5-vision.webp', '/img/covers/notebook/20261105/yolov5-pollination.webp');
covers.set('/img/covers/iscc-plc.png', '/img/covers/notebook/20261105/iscc-secure-factory.webp');
const asset = src => covers.get(src) || src || '/img/avatar.jpg';
const concept = src => asset(src).startsWith('/img/covers/notebook/');
const heading = (label, title, sub = '') => `<header class="page-heading"><span class="eyebrow">${esc(label)}</span><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</header>`;
const tag = text => `<span class="tag">${esc(text)}</span>`;
const postUrl = post => post?.url || '/archives/';
const projectUrl = project => `/projects/${project.id}/`;
// Project pages share their exhibition artwork with Open Graph; article covers stay independent.
// Home alone uses a dedicated wide blueprint for its compact leading-project row.
const projectCover = project => project.id === 'ruikang' ? '/img/workshop/ruikang-blueprint.webp' : asset(project.cover);
const projectAlt = project => `${project.title}封面${project.id === 'ruikang' || concept(project.cover) ? '，AI 概念插画，非比赛现场照片' : ''}`;
// Action node, Label input and Magnetic select on Bencho are interaction references;
// these renderers keep the original data, link destinations and native controls.
const projectCoverLink = (project, {wide = false, lazy = true, label}) => `
  <a class="project-cover" href="${projectUrl(project)}">
    ${wide?'<picture><source media="(max-width: 760px)" srcset="/img/workshop/ruikang-blueprint.webp" width="1672" height="941">':''}
    <img src="${wide ? '/img/fieldnotes/project-banner-ac71989ce5.webp' : projectCover(project)}" alt="${esc(projectAlt(project))}" width="${wide ? 2172 : 1200}" height="${wide ? 724 : 675}"${lazy ? ' loading="lazy"' : ''}>
    ${wide?'</picture>':''}
    <span class="image-tag">${esc(label)}</span>
    <span class="project-cover-tab" aria-hidden="true">${icon('arrow')}</span>
  </a>`;
const sectionTitle = (title, hint) => `<div class="folio-title"><h1>${icon('blossom')}${esc(title)}</h1><p>${esc(hint)}</p></div>`;
const archiveSearch = `<div class="search-box">
  ${icon('search')}
  <input type="search" id="search" placeholder="例如：ROS、YOLOv5" autocomplete="off" enterkeyhint="search">
  <label for="search">搜索标题、标签或正文</label>
  <kbd aria-hidden="true">/</kbd>
</div>`;
const archiveControls = categories => `<section class="archive-controls" aria-label="查找文章">
  <div class="filter-bar" role="group" aria-label="文章分类">${['全部',...categories].map((category,index) =>
    `<button type="button" data-filter="${esc(category)}" aria-pressed="${index===0}">${esc(category)}</button>`).join('')}</div>
</section>`;
const active = page => page.__post || page.archive || page.category || page.tag || /^(archives|categories|tags)\//.test(page.path) ? '文章' : String(page.path).startsWith('projects/') ? '项目' : String(page.path).startsWith('daily/') ? '小记' : String(page.path).startsWith('about/') ? '关于' : page.path === 'index.html' ? '首页' : '';
const normalize = post => ({source: post, title: post.title, description: post.description || String(post.content || '').replace(/<[^>]*>/g,'').slice(0,130), cover: asset(post.cover), project_id: post.project_id, id: post.log_id || '', url: '/' + post.path.replace(/index\.html$/, ''), content: post.content || '', date: post.date.format('YYYY-MM-DD'), tags: names(post.tags), category: names(post.categories)[0] || '记录'});

hexo.extend.filter.register('before_post_render', data => {
  data.cover = asset(data.cover);
  return data;
});
hexo.extend.helper.register('notebook_active', active);
hexo.extend.helper.register('notebook_head', function(page) {
  const title = page.tag ? `标签：${page.tag}` : page.category ? `分类：${page.category}` : page.archive ? '文章' : page.title || this.config.title;
  const description = page.description || this.config.description;
  const canonical = new URL(String(page.path || '').replace(/index\.html$/, ''), this.config.url).href;
  const shareCover = page.notebook_project ? projectCover(page.notebook_project) : ['index.html', 'projects/index.html'].includes(page.path) ? '/img/workshop/ruikang-blueprint.webp' : asset(page.cover || '/img/covers/ruikang-competition.webp');
  const image = new URL(shareCover, this.config.url).href;
  const titleText = page.path === 'index.html' ? this.config.title : `${title} · ${this.config.title}`;
  return `<title>${esc(titleText)}</title><meta name="description" content="${esc(description)}"><meta name="keywords" content="${esc(names(page.tags).join(', ') || array(this.config.keywords).join(', '))}"><meta name="author" content="${esc(this.config.author)}"><meta name="generator" content="Hexo ${hexo.version}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="${page.__post ? 'article' : 'website'}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:site_name" content="${esc(this.config.title)}"><meta property="og:locale" content="zh_CN"><meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">${page.__post ? `<meta property="article:published_time" content="${page.date.toISOString()}"><meta property="article:modified_time" content="${page.updated.toISOString()}">` : ''}`;
});
hexo.extend.generator.register('notebook-projects', locals => array(locals.data.projects).map(project => ({path:`projects/${project.id}/index.html`,layout:'project',data:{title:project.title,description:project.summary,cover:projectCover(project),notebook_project:project}})));
hexo.extend.generator.register('notebook-404', () => ({path:'404.html',layout:'404',data:{title:'页面未找到',notebook_404:true}}));

hexo.extend.helper.register('notebook_view', function(page) {
  if (String(page.path).startsWith('daily/')) return renderDaily(this.site.data.daily, this.theme.daily);
  const projects = array(this.site.data.projects);
  const representative = projects.find(project => project.id === 'ruikang');
  const achievements = array(this.site.data.achievements);
  const agricultureAward = achievements.find(award => award.id === 'agriculture');
  const isccAward = achievements.find(award => award.id === 'iscc-2026');
  const posts = array(this.site.posts.sort('date', -1)).map(normalize);
  const categories = [...new Set(posts.map(p=>p.category))];
  const featured = posts.find(p=>p.id==='008') || posts[0];
  const featureTitle = featured?.id === '008' ? '睿抗复盘：决赛方案是怎么定下来的' : featured?.title;
  const readingRoute = () => `<aside class="reading-path">
    <details open data-responsive-details>
      <summary>从这里开始读 <span>睿抗系列</span></summary>
      <img src="/img/fieldnotes/reading-jiang.webp" alt="" width="480" height="320">
      <div>${[['010','完整经历','从初赛到国一'],['008','工程取舍','决赛方案复盘'],['009','技术深入','四套视觉方案']].map(([id,title,caption],i) => {
        const post = posts.find(item => item.id === id);
        return post ? `<a href="${postUrl(post)}"><span>0${i+1}</span><div><strong>${title}</strong><small>${caption}</small></div>${icon('arrow')}</a>` : '';
      }).join('')}</div>
    </details>
  </aside>`;
  const repro = post => this.notebook_repro(post);
  const entryFacts = post => `<div class="entry-facts">${[['日志状态',post.log_status],['运行系统',post.log_system],['关注问题',post.log_focus]].filter(([,value])=>value).map(([label,value])=>`<span><small>${esc(label)}</small>${esc(({completed:'已完成',pending:'待验证',verified:'已复现',archived:'已归档',ongoing:'记录中'})[value] || value)}</span>`).join('')}</div>`;
  const comments = post => {
    const g = this.theme.giscus;
    if (post.comments === false || !g?.repo) return '';
    return `<section id="post-comment" class="comments-section"><div class="comment-head"><h2 class="comment-headline">交流与评论</h2></div><div id="giscus-wrap"><button class="button" id="load-comments" type="button" ${Object.entries(g).map(([key,value])=>`data-${key.replaceAll('_','-')}="${esc(value)}"`).join(' ')}>加载评论</button></div><p class="muted comment-note">使用 GitHub 账号参与讨论。</p></section>`;
  };
  const noteRow = p => `<article class="note-row">
    <div class="note-date"><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time><span>LOG ${p.id}</span></div>
    <div><span class="category">${esc(p.category)}</span><h3><a href="${postUrl(p)}">${esc(p.title)}</a></h3><p>${esc(p.description)}</p></div>
    <a class="row-arrow" href="${postUrl(p)}" aria-label="阅读${esc(p.title)}">↗︎</a>
  </article>`;
function postCard(p) {
  return `<article class="post-card">
    <a class="post-card-cover" href="${postUrl(p)}"><img src="${asset(p.cover)}" alt="${esc(p.title)}${concept(p.cover) ? "封面，AI 概念插画" : "封面"}" width="1200" height="675" loading="lazy"><span class="image-tag">${esc(p.category)}</span></a>
    <div class="post-card-body"><div class="card-meta"><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time><span>LOG ${p.id}</span></div><h3><a href="${postUrl(p)}">${esc(p.title)}</a></h3><p>${esc(p.description)}</p><div class="card-bottom"><span>${esc((p.tags||[]).slice(0,2).join(' / '))}</span><a href="${postUrl(p)}" aria-label="阅读${esc(p.title)}">阅读全文 ↗︎</a></div></div>
  </article>`;
}
  const archiveEntry = (p, i) => `<article class="archive-entry" data-note data-category="${esc(p.category)}" data-search="${esc([p.title,p.description,p.category,...p.tags].join(' '))}">
    <a href="${postUrl(p)}" aria-label="${esc(p.title)}">
      <div class="archive-photo"><img src="${esc(p.cover)}" alt="${concept(p.cover) ? 'AI 概念插画，非现场照片' : ''}" width="1200" height="675"${i > 1 ? ' loading="lazy"' : ''}></div>
      <div class="archive-meta"><span>${esc(p.category)}</span><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time></div>
      <h3>${esc(p.title)}</h3><p>${esc(p.description)}</p>${icon('arrow')}
    </a>
  </article>`;
  const homeProject = (p, lead = false) => `<article class="selected-project${lead?' selected-project-lead':''}">
    ${projectCoverLink(p,{wide:lead,label:`${p.code} · 概念插画`})}
    <div class="selected-project-copy">
      <h3><a href="${projectUrl(p)}">${esc(p.title)}</a></h3>
      ${lead?`<span class="result-ticket">${esc(p.result)}</span>`:''}
      <p>${esc(p.summary)}</p><div class="role-line">${icon('user')}<span>本人角色</span>${esc(p.role)}</div>
      <div class="selected-project-links"><a class="text-link" href="${projectUrl(p)}">项目档案 ↗</a>${lead&&featured?`<a class="text-link" href="${postUrl(featured)}">阅读复盘 →</a>`:''}</div>
    </div></article>`;
  // The map is an editorial selection, not a second copy of the posts database.
  const renderHome = () => {
    const illustrations = new Map();
    const byId = new Map(posts.map(post => [post.id, post]));
    const stations = this.site.data.home.stations.map((station, stop) => ({
      ...station,
      number: String(stop + 1).padStart(2, '0'),
      notes: station.notes.map(({log_id, teaser, letter, illustration}) => {
        const post = byId.get(log_id);
        if (!post) throw new Error(`阅读地图：找不到 ${station.name} 站的手记 ${log_id}`);
        if (illustration) illustrations.set(log_id, illustration);
        const {title, category, date, url, cover} = post;
        return {stop, title, category, date, url, cover: illustration || cover, teaser, letter};
      })
    }));
    const homeNotes = posts.filter(post => post !== featured).slice(0, 4).map(post =>
      postCard({...post, cover: illustrations.get(post.id) || post.cover})
    ).join('');
    return `
${this.partial('_partial/reading-map', {stations})}
<div class="home-layout">
  <section class="home-latest" aria-labelledby="latest-title">
    <div class="section-title"><div><span class="eyebrow">LATEST NOTES</span><h2 id="latest-title">最新手记</h2></div><a class="text-link" href="/archives/">全部文章 ↗</a></div>
    <div class="post-grid">${homeNotes}</div>
  </section>
  <section class="home-featured" aria-labelledby="featured-title">
    <div class="section-title"><div><span class="eyebrow">FEATURED NOTE</span><h2 id="featured-title">精选复盘</h2></div></div>
    <article class="feature-note">
      <a class="cover" href="${postUrl(featured)}"><img src="${asset(featured.cover)}" width="1200" height="675" alt="${esc(featureTitle)}封面，AI 概念插画" loading="lazy"></a>
      <div class="feature-copy">
        <div class="feature-meta"><span class="category">${esc(featured.category)}</span><time datetime="${featured.date}">${featured.date.replaceAll('-','.')}</time></div>
        <h2><a href="${postUrl(featured)}">${esc(featureTitle)}</a></h2>
        <p>${esc(featured.description)}</p>
        <a class="text-link" href="${postUrl(featured)}">进入完整复盘 ↗</a>
      </div>
    </article>
    <details class="tuning-player" data-tuning-player>
      <summary>${icon('play')}<span class="watch-label">看一段调车日常</span><span class="return-label">收起短片</span><span class="film-duration">00:50</span></summary>
      <figure class="tuning-screen"><video controls playsinline preload="none" poster="/img/workshop/tuning-film-poster.webp" width="1280" height="720" aria-label="播放机器人调试日常短片" aria-describedby="tuning-video-caption">
        <source src="/media/tuning-workshop.mp4" type="video/mp4">
        <track kind="captions" src="/media/tuning-workshop.zh-CN.vtt" srclang="zh-CN" label="声音说明">
        您的浏览器不支持视频播放，可<a href="/media/tuning-workshop.mp4" download>下载短片 MP4</a>观看。
      </video><figcaption id="tuning-video-caption"><strong>工位日常</strong><small>50秒无对白概念短片 · 非比赛实录</small></figcaption></figure>
    </details>
    <a class="text-link" href="/about/">关于我与联系方式 ↗</a>
  </section>
</div>
<section class="selected-projects" aria-labelledby="selected-title">
  <div class="home-feature-spread">
    <section class="result-strip" aria-label="团队结果与站内记录">
      <strong><a href="/about/#results">团队参赛成果 <span>${achievements.length} 项 ↗</span></a></strong>
      <a href="${projectUrl(representative)}">${icon('trophy')}<span>睿抗 · ${esc(representative.result)}</span></a>
      <a href="${esc(agricultureAward.href)}">${icon('medal')}<span>${esc(agricultureAward.project)} · ${esc(agricultureAward.result)}</span></a>
      <a href="${esc(isccAward.href)}">${icon('medal')}<span>ISCC ${esc(isccAward.year)} · ${esc(isccAward.result)}</span></a>
      <a href="/projects/">${icon('layers')}<b>${projects.length}</b> 个项目档案</a>
      <a href="/archives/">${icon('file')}<b>${posts.length}</b> 篇技术手记</a>
    </section>
    <div class="section-title"><div><span class="eyebrow">SELECTED PROJECTS</span><h2 id="selected-title">从赛场，带回来的东西。</h2></div><a class="text-link" href="/projects/">全部项目 ↗</a></div>
    ${homeProject(representative,true)}
  </div>
  <div class="selected-project-grid">${projects.filter(p=>p!==representative).slice(0,2).map(p=>homeProject(p)).join('')}</div>
</section>`;
  };

  const teamAward = (p, logId) => {
    const awards = achievements.filter(a => a.href === `/projects/#project-${p.id}`);
    if (awards.length < 2) return awards[0]?.result || p.result;
    const award = awards.find(a => logId ? a.log_id === logId : a.year === p.award_year);
    if (!award) throw new Error(`找不到对应的项目成绩：${p.title} ${logId || p.award_year}`);
    return `${award.year} ${award.result}`;
  };
  const projectPicker = () => `<section class="project-picker" aria-label="翻看项目封面" hidden>
    <div class="project-picker-index" role="group" aria-label="按项目名称选择预览">
      ${projects.map((p,i)=>`<button type="button" class="project-picker-choice" aria-pressed="${i===0}" data-project-title="${esc(p.title)}" data-project-role="${esc(p.role)}" data-project-award="${esc(teamAward(p))}" data-project-href="${projectUrl(p)}">
        <span aria-hidden="true">${String(i+1).padStart(2,'0')}</span>${esc(p.preview_label || p.title)}${icon('arrow')}
      </button>`).join('')}
    </div>
    <div class="project-picker-strip" aria-hidden="true">${projects.map((p,i)=>`<div class="project-picker-frame"><img src="${projectCover(p)}" alt="" width="1200" height="675"${i===0?'':' loading="lazy"'}><span>${String(i+1).padStart(2,'0')}</span></div>`).join('')}</div>
    <div class="project-picker-caption">
      <strong data-picker-title></strong>
      <small data-picker-role></small>
      <span class="project-prize">${icon('trophy')}团队 · <span data-picker-award></span></span>
      <a class="button" data-picker-link>查看档案 ${icon('arrow')}</a>
    </div>
  </section>`;

  const renderProjects = () => `<header class="folio-head">
    ${sectionTitle('项目档案','从能跑起来，到知道为什么能跑。')}
    <span class="art-credit">AI 概念插画 · 非比赛现场照片</span>
  </header>
  ${projectPicker()}
  <section class="project-index" aria-labelledby="project-index-title">
    <header><h2 id="project-index-title">项目一览</h2><span>团队成绩与我的分工</span></header>
    ${projects.map(p => {
      const count = posts.filter(post => post.project_id === p.id).length;
      return `<article class="project-list-item" id="project-${esc(p.id)}">
        <a class="project-cover" href="${projectUrl(p)}" aria-label="查看档案：${esc(p.title)}">
          <span class="project-stamp">
            <img src="${projectCover(p)}" alt="" width="1200" height="675" loading="lazy">
            <span class="project-cover-tab" aria-hidden="true">${icon('arrow')}</span>
          </span>
          <div class="project-list-copy">
            <small>${esc(p.period)} · ${esc(p.team)}</small>
            <h3>${esc(p.title)}</h3>
            <p class="project-prize">${icon('trophy')}团队 · ${esc(teamAward(p))}</p>
            <p class="project-role">${esc(p.role)}</p>
          </div>
        </a>
        <p class="project-list-description">${esc(p.summary)}</p>
        <div class="project-list-extra"><span>${p.stack.map(item=>`<span>${esc(item)}</span>`).join(' · ')}</span>
          <a href="${projectUrl(p)}${count ? '#project-notes' : ''}">${count ? `${count} 篇手记` : '查看档案'} ${icon('arrow')}</a>
        </div>
      </article>`;
    }).join('')}
  </section>`;

  const renderProject = p => {
    const related = posts.filter(post => post.project_id === p.id);
    const index = projects.indexOf(p);
    const previous = projects[index-1];
    const next = projects[index+1];
    return `<a class="breadcrumb" href="/projects/">← 全部项目</a>
<div class="project-intro">
  ${heading(p.code,p.title,p.summary)}
  <section class="project-brief" aria-label="项目概要">
    <dl class="project-brief-facts"><div><dt>项目周期</dt><dd>${esc(p.period)}</dd></div><div><dt>团队</dt><dd>${esc(p.team)}</dd></div><div class="brief-role"><dt>本人角色</dt><dd>${esc(p.role)}</dd></div></dl>
    <div class="project-brief-result">${icon('trophy')}<span>团队成果</span><p>${esc(p.result).replace(/(?:国家)?(?:一等奖|三等奖)/g, value => `<em>${value}</em>`)}</p></div>
    <nav class="project-brief-links" aria-label="项目阅读入口"><a href="#responsibility">本人职责 ↓</a><a href="#outcome">结果与证据 ↓</a><a href="#project-notes">相关记录（${related.length}）↓</a></nav>
  </section>
  <figure class="project-detail-cover print-photo"><img src="${projectCover(p)}" alt="${esc(projectAlt(p))}" width="1200" height="675"><figcaption>AI 概念插画 · 非比赛现场照片</figcaption></figure>
</div>
<div class="detail-layout"><div>
  <section class="detail-section" id="problem"><span class="eyebrow">01 / PROBLEM</span><h2>要解决什么</h2><p>${esc(p.problem)}</p></section>
  <section class="detail-section" id="responsibility"><span class="eyebrow">02 / RESPONSIBILITY</span><h2>我负责的部分</h2><ul class="responsibility-list">${p.responsibilities.map(item=>`<li>${esc(item)}</li>`).join('')}</ul><div class="boundary"><h3>协作边界</h3><p>${esc(p.boundary)}</p></div></section>
  <section class="detail-section" id="system-route"><span class="eyebrow">03 / SYSTEM ROUTE</span><h2>系统路线</h2><ol class="system-route">${p.route.map((item,i)=>`<li><span>${String(i+1).padStart(2,'0')}</span>${esc(item)}</li>`).join('')}</ol></section>
  <section class="detail-section" id="outcome"><span class="eyebrow">04 / EVIDENCE</span><h2>结果与证据</h2><p>${esc(p.result)}</p><div class="evidence-note"><span>公开材料与验证边界</span><p>${esc(p.evidence)}</p></div></section>
  <section class="detail-section" id="project-notes"><span class="eyebrow">05 / FIELD NOTES</span><h2>继续阅读</h2>${related.map(noteRow).join('')}</section>
</div><aside class="project-facts"><div class="project-stack"><h2>技术栈</h2><div class="tags">${p.stack.map(tag).join('')}</div></div><details open data-responsive-details><summary>本页目录</summary><nav aria-label="项目目录">${[['problem','要解决什么'],['responsibility','我负责的部分'],['system-route','系统路线'],['outcome','结果与证据'],['project-notes','继续阅读']].map(([id,label],i)=>`<a href="#${id}"><span>0${i+1}</span>${label}</a>`).join('')}</nav></details></aside></div>
<nav class="project-pagination" aria-label="浏览其他项目">${previous?`<a href="${projectUrl(previous)}">← 上一项目<span>${esc(previous.title)}</span></a>`:'<a href="/projects/">← 全部项目</a>'}${next?`<a href="${projectUrl(next)}">下一项目 →<span>${esc(next.title)}</span></a>`:'<a href="/projects/">全部项目 →</a>'}</nav>`;
  };

  const renderArchive = () => {
    const listing = page.path === 'archives/index.html' ? posts : array(page.posts).map(normalize);
    const archiveTitle = page.tag ? `标签：${page.tag}` : page.category ? `分类：${page.category}` : page.year ? `${page.year}${page.month ? ` / ${page.month}` : ''} 的记录` : '技术手记';
    const scoped = page.tag || page.category || page.year;
    return `<header class="folio-head archive-head">
      ${sectionTitle(archiveTitle, scoped ? '在当前列表中查找手记。' : '车不动的时候，故事才刚开始。')}
      ${archiveSearch}
    </header>
    <div class="archive-layout">
      ${archiveControls(categories)}
      ${readingRoute()}
      <section class="archive-main" aria-label="文章列表">
        <div class="archive-caption">
          <span class="archive-count"><span id="result-count" role="status" aria-live="polite">${listing.length} 篇记录</span><span class="archive-count-visual" aria-hidden="true" hidden><span class="archive-count-digits"></span> 篇记录</span></span>
          ${scoped ? '<a href="/archives/">← 全部文章</a>' : '<span>按发布时间 · 新 → 旧</span>'}
          <div class="archive-views" role="group" aria-label="文章显示方式" hidden>
            <button type="button" aria-pressed="true" data-view="gallery">${icon('gallery')}图文</button>
            <button type="button" aria-pressed="false" data-view="list">${icon('list')}目录</button>
          </div>
        </div>
        <div class="archive-list">${listing.map(archiveEntry).join('')}</div>
        <section class="empty-state" id="empty-state" hidden><span class="empty-glyph" aria-hidden="true">⌕</span><h2>没有找到相关手记。</h2><p>换个关键词，或者重新查看当前列表。</p><button type="button" class="button" data-reset-search>重置筛选 ↻</button><a class="text-link" href="/archives/">查看全部文章 →</a></section>
      </section>
      <aside class="topic-card"><h2>按项目找记录</h2>
        <div class="project-topic-links">${projects.map(p=>`<a href="${projectUrl(p)}#project-notes">${esc(p.title)} ${icon('arrow')}</a>`).join('')}</div>
        <nav aria-label="浏览主题"><a class="text-link" href="/categories/">分类索引</a><a class="text-link" href="/tags/">全部标签</a></nav>
      </aside>
    </div>${page.total > 1 ? `<nav class="pagination" aria-label="文章分页">${this.paginator({prev_text:'← 上一页',next_text:'下一页 →'})}</nav>` : ''}`;
  };
  const renderArticle = p => {
    const headings = [];
    let html = p.content.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g, (match, level, attrs, text) => {
      const id = attrs.match(/\bid="([^"]+)"/)?.[1] || `section-${headings.length+1}`;
      headings.push({id,level,text:text.replace(/<[^>]*>/g,'')});
      if (level === '2') {
        attrs += ' data-field-section';
        const plain = text.replace(/<[^>]*>/g, '').trim();
        // Authored section numbers remain the only number when already present.
        if (!/^(?:第[一二三四五六七八九十百\d]+|[一二三四五六七八九十]+[、.．]|\d+[、.．)）\s])/u.test(plain)) attrs += ' data-field-heading';
      }
      return `<h${level}${/\bid=/.test(attrs) ? attrs : `${attrs} id="${id}"`}>${text}</h${level}>`;
    });
    const figures=[];
    html=html.replace(/<figure\b[\s\S]*?<\/figure>/g, match=>`NOTEBOOK_FIGURE_${figures.push(match)-1}_END`);
    html=html.replace(/<table\b([^>]*)>([\s\S]*?)<\/table>/g, (_, attrs, body) => {
      const firstRow = body.match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/)?.[1] || '';
      const wide = (firstRow.match(/<(?:th|td)\b/g) || []).length >= 5;
      return `<div class="table-scroll${wide ? ' table-wide' : ''}" tabindex="0" role="region" aria-label="可横向滚动的表格"><span class="table-scroll-hint">↔ 可左右滑动，查看表格其余列</span><table${attrs}>${body}</table></div>`;
    });
    html=html.replace(/NOTEBOOK_FIGURE_(\d+)_END/g,(_,index)=>figures[index]);
    const project=projects.find(x=>x.id===p.project_id);
    const chapters = headings.filter(h => h.level === '2');
    const chapterMeter = chapters.length > 1 ? `<span class="toc-meter" aria-hidden="true" hidden>${chapters.map(() => '<span class="toc-meter-step"><i></i><b></b></span>').join('')}</span>` : '';
    const verification = repro(p.source);
    return `<a class="breadcrumb" href="/archives/">← 全部文章</a>
      <header class="article-heading">
        <div class="article-heading-copy">
          <div class="article-meta"><span class="category">${esc(p.category)}</span><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time><span class="eyebrow">LOG ${p.id}</span></div>
          <h1>${esc(p.title)}</h1><p>${esc(p.description)}</p>
          <div class="tags">${p.tags.slice(0,5).map(tag).join('')}</div>
        </div>
        <figure class="print-photo"><img class="article-cover" src="${esc(p.cover)}" alt="${esc(p.title)}${concept(p.cover) ? '封面，AI 概念插画' : '封面'}" width="1200" height="675">
          ${concept(p.cover) ? '<figcaption><span class="cover-credit">封面为 AI 概念插画，用于主题表达</span></figcaption>' : ''}
        </figure>
      </header>
      <div class="reading-layout">
        <article class="prose">
          ${project ? `<section class="article-project-summary" aria-label="项目与职责">
            <a class="project-context" href="${projectUrl(project)}">${icon('folder')}<strong>${esc(project.title)}</strong><span>项目档案 ↗</span></a>
            <div>${esc(project.team)} <strong>${esc(project.role)}</strong><span>团队 · ${esc(teamAward(project, p.id))}</span></div>
            <small>${esc(project.boundary)}</small>
          </section>` : ''}
          ${verification ? `<details class="verification"><summary>复现与验证<span>环境、证据与相关材料</span></summary>${entryFacts(p.source)}${verification}</details>` : entryFacts(p.source)}
          ${html}
          <div class="article-end"><span class="eyebrow">END OF NOTE / ${p.id}</span><a class="text-link" href="/archives/">继续阅读其他记录 →︎</a></div>${comments(p.source)}
        </article>
        ${headings.length ? `<aside class="toc"><details open data-responsive-details><summary>本篇目录${chapterMeter}</summary><nav aria-label="文章目录">${headings.map(h=>`<a class="toc-level-${h.level}" href="#${h.id}">${esc(h.text)}</a>`).join('')}</nav></details>${project ? `<a class="text-link toc-project" href="${projectUrl(project)}">返回项目档案 ↗</a>` : ''}<a class="back-top" href="#main">回到顶部 ↑</a></aside>` : ''}
      </div>`;
  };
  const awards = () => `<div class="awards">${achievements.map(a => {
    const title = a.href ? `<a href="${esc(a.href)}">${esc(a.project)}</a>` : esc(a.project);
    return `<div class="award"><span>${icon('trophy')}${esc(a.year)}</span><div><h3>${title}<span class="award-result">${esc(a.result)}</span></h3><p>${esc(a.event)}</p></div></div>`;
  }).join('')}</div>`;
  if (page.__post) return renderArticle(normalize(page));
  if (page.notebook_project) return renderProject(page.notebook_project);
  if (page.path === 'projects/index.html') return renderProjects();
  if (page.path === 'about/index.html') {
    const fieldDeck = `<section class="field-deck" id="field-deck" aria-labelledby="field-deck-title">
      <header class="field-deck-intro"><h2 id="field-deck-title">从项目认识我<span>。</span></h2><p>从导航到视觉，翻一翻我的项目手记。</p></header>
      <div id="about-card-swap"><ul class="field-deck-fallback">${projects.map(project => `<li><a href="${projectUrl(project)}" data-cover="${esc(projectCover(project))}" data-role="${esc(project.role)}" data-alt="${esc(projectAlt(project))}">${esc(project.title)}</a></li>`).join('')}</ul></div>
      <a class="text-link field-deck-all" href="/projects/">查看全部项目 ${icon('arrow')}</a>
    </section>`;
    return page.content.replace(/<div id="notebook-field-deck">\s*<\/div>/, () => fieldDeck)
      .replace(/<div id="notebook-awards">\s*<\/div>/, awards()).replace(/<span data-field-icon="([a-z]+)"><\/span>/g, (_, name) => icon(name));
  }
  if (page.path === 'downloads/index.html') return this.notebook_resources(this.site.posts);
  if (page.type === 'tags' || page.type === 'categories') {
    const items = array(this.site[page.type]);
    const isTags = page.type === 'tags';
    items.sort((a,b) => b.length - a.length || a.name.localeCompare(b.name, 'zh-CN'));
    return `<header class="folio-head">${sectionTitle(isTags ? '文章标签' : '文章分类', `共 ${items.length} 个${isTags ? '标签' : '分类'}，按手记篇数排列。`)}<a class="text-link" href="/archives/">全部手记 →</a></header>
      <div class="taxonomy-grid ${isTags ? 'taxonomy-tags' : 'taxonomy-categories'}">${items.map(item => `<a class="taxonomy-item" href="/${item.path}"><h2>${esc(item.name)}</h2><span class="muted">${item.length} 篇</span>${icon('arrow')}</a>`).join('')}</div>`;
  }
  if (page.notebook_404) return `<section class="not-found"><div class="not-found-copy"><span class="eyebrow">OFF THE ROUTE / 走错一个航点</span><div class="lost-field"><strong>404</strong></div><h1>这页走丢了。</h1><p>暂时没有找到这个页面。换一条路线，继续探索。</p><div class="hero-actions"><a class="button" href="/">回到首页 ↗</a><a class="secondary-button" href="/archives/#search">搜索文章 →</a></div><a class="text-link" href="/projects/">或者，翻开一份项目档案 ↗</a></div><img class="detour-illustration" src="/img/fieldnotes/detour-notebook-13bcf3e306.webp" alt="" aria-hidden="true" width="1536" height="1024"></section>`;
  if (page.path === 'music/index.html') return `<section class="music-page">${page.content || ''}</section>`;
  if (page.archive || page.category || page.tag || page.current > 1) return renderArchive();
  if (page.path === 'index.html') return renderHome();
  return heading('NOTEBOOK / 生活与记录',page.title,page.description)+`<article class="prose standalone-page">${page.content || ''}</article>`;
});
