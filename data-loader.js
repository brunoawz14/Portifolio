// ==================== DATA LOADER ====================
// Loads portfolio data from data.json and renders dynamic sections.
// Falls back to hardcoded HTML if data.json is unavailable.

(function () {
  const DATA_URL = 'data.json';
  const english = document.documentElement.lang.startsWith('en');
  let data = null;
  let defaults = {};

  // Escape HTML para injecao segura em innerHTML
  function esc(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#x27;'}[c]));
  }

  async function loadData() {
    let stored;
    try {
      stored = JSON.parse(localStorage.getItem('portfolio-admin-data'));
    } catch (e) { /* Use data.json if the local draft cannot be read. */ }

    // The English page also uses the file to translate entries from older drafts.
    try {
      if (!stored || english) {
        const resp = await fetch(DATA_URL + '?t=' + Date.now());
        if (!resp.ok) throw new Error('data.json not found');
        defaults = await resp.json();
      }
    } catch (e) {
      console.warn('data.json not available, using hardcoded content.');
    }
    data = stored || defaults;
    renderAll();
  }

  function renderAll() {
    if (!data) return;
    renderProfile();
    renderStats();
    renderTechnologies();
    renderProjects();
    renderCertifications();
    renderEducation();
    updateTypingPhrases();
    updateMetaTags();
    reinitScrollObserver();
  }

  function localized(record, key, fallback = '') {
    return english ? record?.[key + 'En'] || fallback : record?.[key] ?? fallback;
  }

  function validUrl(url) {
    return Security.isValidUrl(url) ? url : '';
  }

  function renderProfile() {
    const profile = data.profile;
    if (!profile) return;
    const name = document.querySelector('.hero-title');
    if (name && profile.name) {
      const words = profile.name.trim().split(/\s+/);
      const last = words.pop();
      name.innerHTML = `${words.length ? esc(words.join(' ')) + '<br>' : ''}${esc(last)}<span class="title-dot">.</span>`;
    }
    const description = localized(profile, 'description', defaults.profile?.descriptionEn);
    if (description) document.querySelector('.hero-description').textContent = description;
    const about = english && !profile.aboutEn?.length ? defaults.profile?.aboutEn : localized(profile, 'about');
    if (Array.isArray(about)) {
      document.querySelector('.about-text').innerHTML = about.map(p => `<p>${esc(p)}</p>`).join('');
    }
    document.querySelectorAll('[data-info]').forEach(element => {
      const key = element.dataset.info;
      element.textContent = localized(profile.info, key, english ? defaults.profile?.info?.[key + 'En'] || element.textContent : element.textContent);
    });

    const social = profile.social || {};
    document.querySelectorAll('[data-social]').forEach(link => {
      const key = link.dataset.social;
      const url = key === 'email'
        ? (Security.isValidEmail(social.email) ? 'mailto:' + social.email : '')
        : validUrl(social[key]);
      if (url) link.href = url;
      link.hidden = !url;
      if (key === 'email' && url) {
        const address = link.querySelector('p');
        if (address) address.textContent = social.email;
      }
    });
  }

  // ---- STATS ----
  function renderStats() {
    const grid = document.querySelector('.stats-grid');
    if (!grid || !data.stats) return;

    grid.innerHTML = data.stats.map(s => {
      const translation = defaults.stats?.find(item => item.label === s.label);
      return `
      <div class="stat-item">
        <span class="stat-number" data-target="${parseInt(s.target) || 0}">0</span>
        ${s.suffix ? `<span class="stat-suffix">${esc(s.suffix)}</span>` : ''}
        <span class="stat-label">${esc(localized(s, 'label', translation?.labelEn))}</span>
        <span class="stat-detail">${esc(localized(s, 'detail', translation?.detailEn))}</span>
      </div>
    `;
    }).join('');

    reinitCounters();
  }

  // ---- TECHNOLOGIES ----
  function renderTechnologies() {
    const grid = document.querySelector('.technologies-grid');
    if (!grid || !data.technologies) return;

    grid.innerHTML = data.technologies.map(cat => `
      <div class="tech-category">
        <h3 class="category-title"><i class="${esc(cat.icon)}"></i> ${esc(localized(cat, 'category', categoryNameEn(cat.category)))}</h3>
        <div class="tech-cards">
          ${cat.items.map(tech => {
            const level = Number.parseInt(tech.level, 10);
            return `
            <div class="tech-card ${esc(tech.colorClass)}">
              <div class="tech-icon-wrapper" style="${/^#[0-9a-f]{6}$/i.test(tech.color) ? `background:${hexToRgba(tech.color, 0.1)};color:${esc(tech.color)};` : ''}">
                <i class="${esc(tech.icon)}"></i>
              </div>
              <div class="tech-info">
                <span class="tech-name">${esc(tech.name)}</span>
                ${Number.isInteger(level) ? `<div class="tech-bar">
                  <div class="tech-bar-fill" data-level="${Math.min(100, Math.max(0, level))}"></div>
                </div>` : ''}
              </div>
            </div>
          `;
          }).join('')}
        </div>
      </div>
    `).join('');

    reinitTechBars();
  }

  function categoryNameEn(category) {
    const names = {
      'Banco de dados': 'Databases', Ferramentas: 'Tools', Outra: 'Other',
      'Front-End': 'Web', 'Back-End': 'Backend', Database: 'Databases', DevOps: 'Tools'
    };
    return names[category] || category;
  }

  // ---- PROJECTS ----
  function renderProjects() {
    const grid = document.querySelector('.projects-grid');
    if (!grid || !data.projects) return;

    const projects = [...data.projects];
    // Older browser drafts can still have Origin after the academic project.
    const originIndex = projects.findIndex(p =>
      p.github === 'https://github.com/brunoawz14/Origin-E-commerce' ||
      /^(origin e-commerce|e-commerce origin)$/i.test(p.title)
    );
    if (originIndex > 0) {
      const [origin] = projects.splice(originIndex, 1);
      projects.unshift(origin);
    }

    grid.innerHTML = projects.map(p => {
      const repository = validUrl(p.github);
      const website = validUrl(p.website);
      const translation = defaults.projects?.find(item => (item.github && item.github === p.github) || item.title === p.title);
      const title = localized(p, 'title', translation?.titleEn || p.title);
      const description = localized(p, 'description', translation?.descriptionEn);
      return `
      <div class="project-card">
        <div class="project-header">
          <div class="project-icon">
            <i class="${esc(p.icon)}"></i>
          </div>
          ${repository || website ? `<div class="project-links">
            ${repository ? `<a href="${esc(repository)}" target="_blank" rel="noopener noreferrer" class="project-social" aria-label="${english ? 'View repository' : 'Ver repositório'}">
              <i class="fab fa-github" aria-hidden="true"></i>
            </a>` : ''}
            ${website ? `<a href="${esc(website)}" target="_blank" rel="noopener noreferrer" class="project-social" aria-label="${english ? 'Visit website' : 'Visitar site'}">
              <i class="fas fa-globe" aria-hidden="true"></i>
            </a>` : ''}
          </div>` : ''}
        </div>
        <h3>${esc(title)}</h3>
        ${description ? `<p class="project-description">${esc(description)}</p>` : ''}
        <div class="project-tech-stack">
          ${(p.tags || []).map(t => `<span class="tech-tag">${esc(t)}</span>`).join('')}
        </div>
        ${website ? `<a href="${esc(website)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary project-visit">${english ? 'Visit' : 'Acessar'}</a>` : ''}
      </div>
    `;
    }).join('');
  }

  // ---- CERTIFICATIONS ----
  function renderCertifications() {
    const grid = document.querySelector('.certifications-grid');
    if (!grid || !data.certifications) return;

    grid.innerHTML = data.certifications.map(c => {
      const translation = defaults.certifications?.find(item => item.url === c.url);
      return `
      <a href="${esc(validUrl(c.url))}" target="_blank" rel="noopener noreferrer" class="cert-card" title="${english ? 'View certificate' : 'Ver certificado'}">
        <div class="cert-badge">
          <i class="fas fa-award"></i>
        </div>
        <div class="cert-content">
          <span class="cert-year">${esc(c.year)}</span>
          <h3>${esc(localized(c, 'title', translation?.titleEn || c.title))}</h3>
          <p class="cert-institution">${esc(c.institution)}</p>
          <p class="cert-description">${esc(c.hours)} ${english ? 'of coursework' : 'de carga horária'}</p>
        </div>
        <i class="fas fa-external-link-alt cert-arrow"></i>
      </a>
    `;
    }).join('');
  }

  function renderEducation() {
    const timeline = document.querySelector('.education-timeline');
    if (!timeline || !data.education?.length) return;
    if (english && data.education.some(e => !e.titleEn || !e.yearEn || !e.descriptionEn)) return;
    timeline.innerHTML = data.education.map(e => `
      <div class="timeline-item">
        <div class="timeline-marker"></div>
        <div class="timeline-content">
          <h3>${esc(localized(e, 'title'))}</h3>
          <p class="institution">${esc(localized(e, 'institution', e.institution))}</p>
          <p class="year">${esc(localized(e, 'year'))}</p>
          <p class="description">${esc(localized(e, 'description'))}</p>
        </div>
      </div>
    `).join('');
  }

  // ---- TYPING PHRASES ----
  function updateTypingPhrases() {
    const typing = document.getElementById('typing-text');
    if (!typing) return;
    const role = localized(data.profile, 'role', typing.textContent);
    const phrases = localized(data, 'typingPhrases', ['Java & Spring Boot', 'REST APIs with MySQL']);
    window._typingPhrases = [...new Set([role, ...phrases].filter(Boolean))];
  }

  // ---- META ----
  function updateMetaTags() {
    if (!data.profile) return;
    const role = localized(data.profile, 'role', defaults.profile?.roleEn);
    const description = localized(data.profile, 'description', defaults.profile?.descriptionEn);
    if (!role || !data.profile.name) return;
    document.title = `${data.profile.name} - ${role}`;
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title);
    if (description) {
      const content = `${data.profile.name} — ${role}. ${description}`;
      document.querySelector('meta[name="description"]')?.setAttribute('content', content);
      document.querySelector('meta[property="og:description"]')?.setAttribute('content', content);
    }
  }

  // ---- HELPERS ----
  function hexToRgba(hex, alpha) {
    const clean = hex.replace(/[^#0-9a-fA-F]/g, '');
    if (clean.length < 7) return `rgba(0,255,65,${alpha})`;
    const r = parseInt(clean.slice(1, 3), 16);
    const g = parseInt(clean.slice(3, 5), 16);
    const b = parseInt(clean.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function reinitCounters() {
    const counters = document.querySelectorAll('.stat-number');
    const counterObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const target = parseInt(entry.target.getAttribute('data-target'));
          animateCounter(entry.target, target);
          counterObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    counters.forEach(counter => counterObserver.observe(counter));
  }

  function animateCounter(element, target) {
    let current = 0;
    const increment = target / 40;
    const duration = 1500;
    const stepTime = duration / 40;
    const timer = setInterval(() => {
      current += increment;
      if (current >= target) {
        element.textContent = target;
        clearInterval(timer);
      } else {
        element.textContent = Math.floor(current);
      }
    }, stepTime);
  }

  function reinitTechBars() {
    const bars = document.querySelectorAll('.tech-bar-fill');
    const barObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const level = entry.target.getAttribute('data-level');
          entry.target.style.width = level + '%';
          barObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    bars.forEach(bar => barObserver.observe(bar));
  }

  function reinitScrollObserver() {
    const elements = document.querySelectorAll('.tech-card, .project-card, .cert-card, .timeline-item, .contact-card, .stat-item');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.style.animation = 'fadeInUp 0.6s ease-out forwards';
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -80px 0px' });
    elements.forEach(el => {
      el.style.opacity = '0';
      observer.observe(el);
    });
  }

  // ---- BOOT ----
  loadData();
})();
