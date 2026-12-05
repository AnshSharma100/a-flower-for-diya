const blossoms = ['poppy', 'daisy', 'cornflower', 'california-poppy'];
const $ = selector => document.querySelector(selector);
const dateLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function action(label, click, className = 'soft-button') {
  const button = node('button', label, className);
  button.type = 'button';
  button.addEventListener('click', click);
  return button;
}

function seed(id) {
  let value = 17;
  for (const char of id) value = (Math.imul(value, 31) + char.charCodeAt(0)) >>> 0;
  return value;
}

function flowerImage(id) {
  const image = new Image();
  image.src = '/a-flower-for-diya/art/' + blossoms[seed(id) % blossoms.length] + '.webp';
  image.alt = '';
  image.draggable = false;
  image.decoding = 'async';
  return image;
}

export function bindGarden(load) {
  const field = $('#field-window');
  const track = $('#field-track');
  const notice = $('#new-bloom');
  const panel = $('#memory-dialog');
  const content = $('#panel-content');
  const quizButton = $('#open-quiz');
  const blooms = new Map();
  let wishes = [];
  let byId = new Map();
  let ordered = [];
  let pageCount = 1;
  let panelKind = '';
  let lastFocus;
  let firstLoad = true;
  let refreshing = false;
  let latestId;
  let questions;
  let quizIndex = 0;
  let answers = [];
  let finished = false;
  let quizFromLetter = false;

  function paint(title, kind, ...children) {
    const heading = node('h2', title);
    heading.id = 'panel-title';
    heading.tabIndex = -1;
    const wasOpen = panel.open;
    if (!wasOpen) lastFocus = document.activeElement;
    panel.dataset.panel = panelKind = kind;
    content.replaceChildren(heading, ...children);
    if (!wasOpen) panel.showModal();
    panel.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  $('#close-panel').addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => {
    if (event.target !== panel) return;
    const b = panel.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) panel.close();
  });
  panel.addEventListener('close', () => {
    panelKind = '';
    content.replaceChildren();
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  });

  function openWish(id) {
    const wish = byId.get(id);
    if (!wish) return;
    const items = [];
    if (wish.message) items.push(node('p', wish.message, 'wish-text'));
    if (wish.video || wish.remoteVideo) {
      const player = node('video', '', 'wish-video');
      player.controls = true;
      player.playsInline = true;
      player.preload = 'metadata';
      player.setAttribute('aria-label', 'Birthday video from ' + wish.name);
      const fallback = node('a', 'Download this video', 'ink-link');
      fallback.download = '';
      fallback.hidden = true;
      player.addEventListener('error', () => { player.hidden = true; fallback.hidden = false; });
      items.push(player, fallback);
      if (wish.video) {
        player.src = fallback.href = wish.video;
      } else {
        player.hidden = true;
        const progress = node('p','Opening video…','field-help');
        items.push(progress);
        import('./pages-gift.js?v=reconnect2').then(module => module.loadVideo(id)).then(url => {
          player.src = fallback.href = url;
          player.hidden = false;
          progress.remove();
        }).catch(() => {
          progress.textContent = 'Waiting for the birthday inbox. ';
          progress.append(action('Try again', () => openWish(id), 'ink-link'));
        });
      }
    }
    const actions = node('div', '', 'panel-actions');
    actions.append(action('Wish archive', openArchive, 'ink-link'));
    paint('From ' + wish.name, 'wish', ...items, actions);
  }

  async function copyGuest(event) {
    const url = new URL('/a-flower-for-diya/wish/', location.href).href;
    const button = event.currentTarget;
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = 'Guest link copied';
    } catch {
      window.prompt('Copy the guest link', url);
    }
  }

  function archiveRows() {
    return wishes.map(wish => {
      const li = node('li');
      const read = action('', () => openWish(wish.id), '');
      read.dataset.wish = wish.id;
      read.setAttribute('aria-label', 'Read wish from ' + wish.name);
      const text = node('span');
      text.append(node('strong', wish.name), node('small', wish.message || 'A video wish'));
      const time = node('time', dateLabel.format(new Date(wish.date)));
      time.dateTime = wish.date;
      read.append(flowerImage(wish.id), text, time);
      li.append(read);
      return li;
    });
  }

  function openArchive() {
    const list = node('ul', '', 'archive-list');
    list.append(...archiveRows());
    const empty = node('p', firstLoad ? 'Opening the archive…' : 'Wishes will be kept here as they bloom.');
    empty.id = 'archive-empty';
    empty.hidden = wishes.length > 0;
    const actions = node('div', '', 'panel-actions');
    actions.append(action('Copy guest link', copyGuest, 'ink-link'));
    const legacyFile = $('#import-flower');
    if (legacyFile) actions.append(action('Open an older wish file', () => legacyFile.click(), 'ink-link'));
    paint('Wish archive', 'archive', empty, list, actions);
  }
  $('#open-archive').addEventListener('click', openArchive);

  function createBloom(wish, animate) {
    const button = action('', () => openWish(wish.id), 'bloom');
    button.dataset.wish = wish.id;
    button.setAttribute('aria-label', 'Open flower from ' + wish.name);
    const stem = node('span', '', 'flower-stem');
    stem.append(flowerImage(wish.id));
    button.append(stem, node('span', wish.name, 'flower-name'));
    const variation = seed(wish.id);
    button.style.setProperty('--lean', (variation % 15 - 7) + 'deg');
    button.style.setProperty('--sway-time', (5 + (variation % 19) / 7) + 's');
    button.style.setProperty('--sway-delay', -(variation % 43) / 7 + 's');
    if (animate) {
      button.classList.add('sprouting');
      button.addEventListener('animationend', event => {
        if (event.animationName === 'bloom') button.classList.remove('sprouting');
      });
    }
    blooms.set(wish.id, button);
    track.append(button);
  }

  function updatePanControls() {
    const plot = Math.min(pageCount - 1, Math.round(field.scrollLeft / Math.max(1, field.clientWidth)));
    $('#field-tools').hidden = pageCount <= 1;
    $('#field-back').disabled = plot === 0;
    $('#field-forward').disabled = plot === pageCount - 1;
    $('#plot-count').textContent = (plot + 1) + ' of ' + pageCount;
  }

  function arrangeFlowers() {
    const width = field.clientWidth;
    const height = field.clientHeight;
    if (!width || !height) return;
    const columns = Math.max(3, Math.min(10, Math.floor(width / 119)));
    const rows = 3;
    const capacity = columns * rows;
    pageCount = Math.max(1, Math.ceil(ordered.length / capacity));
    track.style.width = pageCount * width + 'px';
    track.classList.toggle('sparse', ordered.length < 5);
    ordered.forEach((wish, index) => {
      const plot = Math.floor(index / capacity);
      const slot = index % capacity;
      const row = [1, 2, 0][slot % rows];
      const col = (Math.floor(slot / rows) + Math.floor(columns / 2) + row * 2 - 2 + columns) % columns;
      const variation = seed(wish.id);
      const cell = width / columns;
      const shiftX = (((variation >>> 8) % 101) / 100 - .5) * .48;
      const shiftY = (((variation >>> 17) % 101) / 100 - .5) * .14;
      const sizeVariation = .84 + ((variation >>> 2) % 37) / 100;
      const x = plot * width + (col + .5 + shiftX) * cell;
      const y = height * ([.34, .59, .88][row] + shiftY);
      const size = Math.min(height * [.25,.33,.44][row], cell * [.82,1.07,1.37][row], 216) * sizeVariation;
      const button = blooms.get(wish.id);
      button.classList.toggle('plot-label', slot === 0);
      button.dataset.depth = row;
      button.style.left = x + 'px';
      button.style.top = y + 'px';
      button.style.zIndex = row + 1;
      button.style.setProperty('--flower-height', Math.round(size) + 'px');
      button.style.setProperty('--flower-width', Math.max(44, Math.round(size * .57)) + 'px');
    });
    updatePanControls();
  }

  function pan(direction) {
    const current = Math.round(field.scrollLeft / Math.max(1, field.clientWidth));
    field.scrollTo({ left: (current + direction) * field.clientWidth, behavior: reduced.matches ? 'instant' : 'smooth' });
  }
  $('#field-back').addEventListener('click', () => pan(-1));
  $('#field-forward').addEventListener('click', () => pan(1));
  field.addEventListener('scroll', updatePanControls, { passive: true });
  new ResizeObserver(arrangeFlowers).observe(field);
  notice.addEventListener('click', () => {
    const bloom = blooms.get(latestId);
    if (bloom) {
      bloom.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
      bloom.focus({ preventScroll: true });
      openWish(latestId);
    }
    notice.hidden = true;
  });

  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    try {
      const incoming = await load('/api/wishes');
      if (!firstLoad && incoming.length === wishes.length && incoming.every((wish, index) => wish.id === wishes[index].id)) return;
      const fresh = incoming.filter(wish => !byId.has(wish.id));
      byId = new Map(incoming.map(wish => [wish.id, wish]));
      for (const [id, button] of blooms) {
        if (!byId.has(id)) { button.remove(); blooms.delete(id); }
      }
      wishes = incoming;
      ordered = [...incoming].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      for (const wish of fresh) createBloom(wish, !firstLoad);
      arrangeFlowers();
      if (!firstLoad && fresh.length) {
        latestId = fresh[0].id;
        notice.textContent = fresh.length === 1 ? 'New flower from ' + fresh[0].name : fresh.length + ' new flowers';
        notice.hidden = false;
        $('#field-status').textContent = notice.textContent;
      }
      firstLoad = false;
      if (panelKind === 'archive') {
        const focused = document.activeElement?.dataset.wish;
        const empty = $('#archive-empty');
        empty.textContent = 'Wishes will be kept here as they bloom.';
        empty.hidden = wishes.length > 0;
        const list = content.querySelector('.archive-list');
        list.replaceChildren(...archiveRows());
        if (focused) [...list.querySelectorAll('button')].find(b => b.dataset.wish === focused)?.focus({preventScroll:true});
      }
    } catch {
      $('#field-status').textContent = 'Couldn’t refresh the field. Trying again shortly.';
      if (panelKind === 'archive' && firstLoad) $('#archive-empty').textContent = 'Couldn’t load the archive. Trying again shortly.';
    } finally {
      refreshing = false;
    }
  }

  function proofElement(proof) {
    const group = node('div', '', 'answer-proof');
    const large = node('a', '', 'proof-photo');
    large.href = proof.image;
    large.target = '_blank';
    large.rel = 'noopener';
    large.setAttribute('aria-label', 'Open the full-size answer photo');
    const image = new Image();
    image.src = proof.image;
    image.alt = proof.alt;
    large.append(image);
    group.append(large);
    if (proof.video) {
      const play = action('Play the chat recording', () => {
        const video = node('video', '', 'proof-video');
        video.controls = true;
        video.playsInline = true;
        video.poster = proof.image;
        video.src = proof.video;
        video.setAttribute('aria-label', 'Recording of the first chat');
        group.replaceChildren(video);
        video.play().catch(() => {});
        video.focus();
      }, 'ink-link');
      group.append(play);
    }
    return group;
  }

  function renderQuiz() {
    const q = questions[quizIndex];
    const progress = node('p', 'Question ' + (quizIndex + 1) + ' of ' + questions.length, 'quiz-progress');
    if (answers[quizIndex] === undefined) {
      const choices = node('div', '', 'quiz-choices');
      q.choices.forEach((choice, index) => choices.append(action(choice, () => {
        if (answers[quizIndex] !== undefined) return;
        answers[quizIndex] = index;
        renderQuiz();
      }, '')));
      paint(q.question, 'quiz', choices);
      content.prepend(progress);
      return;
    }
    const correct = answers[quizIndex] === q.correct;
    const answer = node('p', q.choices[q.correct], 'quiz-answer');
    const actions = node('div', '', 'panel-actions');
    const last = quizIndex === questions.length - 1;
    actions.append(action(last ? (quizFromLetter ? 'Back to the letter' : 'Back to the field') : 'Next question', () => {
      if (!last) { quizIndex++; renderQuiz(); return; }
      finished = true;
      quizButton.textContent = 'Play the quiz again';
      panel.close();
    }));
    paint(correct ? 'You remembered!' : 'Here’s the answer.', 'quiz', answer, proofElement(q.proof), actions);
    content.prepend(progress);
  }

  async function openQuiz(event) {
    quizFromLetter = event.currentTarget !== quizButton;
    if (finished) { answers = []; quizIndex = 0; finished = false; }
    if (!questions) {
      paint('Our little quiz', 'quiz', node('p', 'Opening the questions…'));
      try {
        questions = (await load('/api/quiz')).questions;
      } catch {
        if (panelKind === 'quiz') paint('Our little quiz', 'quiz', node('p', 'Couldn’t open the quiz. Close it and try again.'));
        return;
      }
      if (!panel.open || panelKind !== 'quiz') return;
    }
    if (!questions.length) { paint('Our little quiz', 'quiz', node('p', 'The questions are still being written.')); return; }
    quizButton.textContent = 'Resume our quiz';
    renderQuiz();
  }
  quizButton.addEventListener('click', openQuiz);

  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  return openQuiz;
}
