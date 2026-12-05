import { bindAlbum } from './album.eeb3e1b1ebc7.js';
import { bindGarden } from './garden.eeb3e1b1ebc7.js';

const $ = selector => document.querySelector(selector);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const parcel = $('#parcel');
const wheelStage = $('#wheel-stage');
const wheelHome = $('#wheel-home');
const wheelDialog = $('#wheel-dialog');
const theater = $('#wheel-theater');
const frontButton = $('#front-view');
let opening = false;
let model;
let preparing;
let photos;
let inView = false;
let nativeFull = false;

async function loadLocal(path) {
  const response = await fetch(path);
  if (response.status === 401) {
    location.replace('/a-flower-for-diya/gift/');
    throw new Error('The keepsake has locked again.');
  }
  if (!response.ok) throw new Error('Couldn’t open this part of the keepsake. Please refresh to try again.');
  return response.json();
}

function navigateToLetter(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (opening) return;
  opening = true;
  $('#cover').classList.add('unsealing');
  setTimeout(() => {
    if (location.hash !== '#letter') history.pushState(null, '', '#letter');
    const heading = $('#letter-heading');
    heading.focus({ preventScroll: true });
    $('#letter').scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth', block: 'start' });
    setTimeout(() => {
      $('#cover').classList.remove('unsealing');
      opening = false;
    }, reduced.matches ? 0 : 700);
  }, reduced.matches ? 0 : 820);
}
parcel.addEventListener('click', navigateToLetter);
$('#open-letter').addEventListener('click', navigateToLetter);
parcel.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || reduced.matches || opening) return;
  const rect = parcel.getBoundingClientRect();
  parcel.style.setProperty('--tilt-x', (4 - (event.clientY - rect.top) / rect.height * 8) + 'deg');
  parcel.style.setProperty('--tilt-y', ((event.clientX - rect.left) / rect.width * 14 - 7) + 'deg');
});
parcel.addEventListener('pointerleave', () => {
  parcel.style.removeProperty('--tilt-x');
  parcel.style.removeProperty('--tilt-y');
});

function renderFallback() {
  $('#wheel-art').hidden = true;
  const fallback = $('#wheel-fallback');
  fallback.hidden = false;
  fallback.setAttribute('aria-label', 'The photo wheel');
  fallback.replaceChildren(...photos.map((photo, index) => {
    const angle = index / photos.length * Math.PI * 2 - Math.PI / 2;
    const image = new Image();
    image.src = photo.src;
    image.alt = photo.alt;
    image.style.left = (50 + Math.cos(angle) * 47) + '%';
    image.style.top = (50 + Math.sin(angle) * 47) + '%';
    return image;
  }));
}

function syncModel() {
  model?.setActive(!document.hidden && (inView || wheelDialog.open));
}

function prepareWheel() {
  if (!photos || preparing) return;
  preparing = import('./wheel.eeb3e1b1ebc7.js').then(({ createWheel }) => {
    model = createWheel(wheelStage, photos, renderFallback);
    model.setFront(wheelDialog.open);
    syncModel();
  }).catch(error => {
    renderFallback();
    console.warn('Could not initialize the 3D wheel', error);
  });
}

new IntersectionObserver(entries => {
  inView = entries[0].isIntersecting;
  if (inView) prepareWheel();
  syncModel();
}, { rootMargin: '130px 0px' }).observe(wheelHome);
document.addEventListener('visibilitychange', syncModel);

frontButton.addEventListener('click', () => {
  if (wheelDialog.open) return;
  wheelHome.style.height = wheelHome.getBoundingClientRect().height + 'px';
  wheelDialog.showModal();
  $('#wheel-screen').append(wheelStage);
  prepareWheel();
  model?.setFront(true);
  syncModel();
  if (document.fullscreenEnabled && theater.requestFullscreen) {
    theater.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }
});
$('#close-wheel').addEventListener('click', () => wheelDialog.close());
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement === theater) nativeFull = true;
  else if (nativeFull) {
    nativeFull = false;
    if (wheelDialog.open) wheelDialog.close();
  }
});
wheelDialog.addEventListener('close', () => {
  if (document.fullscreenElement === theater) document.exitFullscreen().catch(() => {});
  nativeFull = false;
  wheelHome.append(wheelStage);
  wheelHome.style.removeProperty('height');
  model?.setFront(false);
  syncModel();
  frontButton.focus({ preventScroll: true });
});

function showLetter(letter, openQuiz) {
  $('#letter-heading').textContent = letter.greeting;
  $('#letter-body').replaceChildren(...letter.paragraphs.map(line => {
    if (line === '---') return document.createElement('hr');
    const paragraph = document.createElement('p');
    if (line.quiz) {
      const button = document.createElement('button');
      button.className = 'ink-link letter-quiz';
      button.type = 'button';
      button.textContent = line.quiz;
      button.addEventListener('click', openQuiz);
      paragraph.append(button);
    } else {
      for (const [i, part] of line.split('**').entries()) {
        if (i % 2) {
          const strong = document.createElement('strong');
          strong.textContent = part;
          paragraph.append(strong);
        } else paragraph.append(part);
      }
    }
    return paragraph;
  }));
  $('#letter-signoff').textContent = letter.signoff || '';
  $('#signature').textContent = letter.signature || '';
}
export async function startGift(load, loadVideo) {
  const openQuiz = bindGarden(load, loadVideo);
  try {
    const keepsake = await load('/api/content');
    showLetter(keepsake.letter, openQuiz);
    const toggle = $('#letter-original');
    if (keepsake.originalLetter) {
      toggle.hidden = false;
      $('.handwritten-letter').classList.add('long-letter');
      toggle.addEventListener('click', () => {
        const original = toggle.getAttribute('aria-pressed') === 'false';
        toggle.setAttribute('aria-pressed', String(original));
        showLetter(original ? keepsake.originalLetter : keepsake.letter, openQuiz);
      });
    }
    photos = keepsake.wheelPhotos || keepsake.photos;
    bindAlbum(keepsake.albumIntro ? [{ intro: keepsake.albumIntro }, ...keepsake.photos] : keepsake.photos);
    if (inView || wheelDialog.open) prepareWheel();
  } catch (error) {
    console.error('Unable to open the keepsake.', error);
    const status = $('#gift-error');
    status.textContent = 'Couldn’t open the letter. Reopen your gift link to try again.';
    status.hidden = false;
  }
}

if (!document.documentElement.hasAttribute('data-pages')) await startGift(loadLocal);
