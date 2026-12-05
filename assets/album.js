const compact = matchMedia('(max-width: 560px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function leaf(photo, side) {
  const page = document.createElement('article');
  page.className = 'album-page';
  page.dataset.side = side;
  if (!photo) return page;
  if (photo.intro) {
    const dedication = document.createElement('h3');
    dedication.className = 'album-dedication';
    dedication.textContent = photo.intro;
    page.append(dedication);
    return page;
  }
  const print = document.createElement('figure');
  print.className = 'album-print';
  if (photo.format) print.dataset.format = photo.format;
  const image = new Image();
  image.src = photo.src;
  image.alt = photo.alt;
  image.draggable = false;
  image.decoding = 'async';
  print.append(image);
  const title = document.createElement('h3');
  title.textContent = photo.title;
  const caption = document.createElement('p');
  caption.textContent = photo.caption || '';
  page.append(print);
  if (photo.title) page.append(title);
  if (photo.caption) page.append(caption);
  return page;
}

export function bindAlbum(photos) {
  const book = document.querySelector('#book');
  const leaves = document.querySelector('#album-leaves');
  const back = document.querySelector('#book-back');
  const next = document.querySelector('#book-forward');
  const counter = document.querySelector('#book-page');
  let index = 0;
  let flipping;
  let touch;
  const stride = () => compact.matches ? 1 : 2;

  function controls() {
    back.disabled = Boolean(flipping) || index === 0;
    next.disabled = Boolean(flipping) || index + stride() >= photos.length;
    counter.textContent = photos.length
      ? (Math.floor(index / stride()) + 1) + ' of ' + Math.ceil(photos.length / stride())
      : '';
  }

  function render() {
    leaves.replaceChildren(leaf(photos[index], compact.matches ? 'right' : 'left'));
    if (!compact.matches) leaves.append(leaf(photos[index + 1], 'right'));
    controls();
  }

  async function turn(direction) {
    const destination = index + direction * stride();
    if (flipping || destination < 0 || destination >= photos.length) return;
    if (reduced.matches) {
      index = destination;
      render();
      return;
    }
    const forward = direction > 0;
    let animation;
    if (compact.matches) {
      // At reading size on phones the facing leaf lies outside the binding.
      const old = leaves.firstElementChild;
      const incoming = leaf(photos[destination], 'right');
      leaves.append(incoming);
      old.classList.add('single-turn');
      animation = old.animate([
        { transform: 'rotateY(0deg)', opacity: 1 },
        { transform: 'rotateY(' + (-direction * 78) + 'deg)', opacity: 0 }
      ], { duration: 400, easing: 'cubic-bezier(.3,.05,.27,1)', fill: 'forwards' });
    } else {
      const sheet = document.createElement('div');
      sheet.className = 'turning-sheet ' + (forward ? 'forward' : 'backward');
      sheet.setAttribute('aria-hidden', 'true');
      const front = document.createElement('div');
      const reverse = document.createElement('div');
      front.className = 'turn-side';
      reverse.className = 'turn-side reverse';
      front.append(leaf(photos[index + (forward ? 1 : 0)], forward ? 'right' : 'left'));
      reverse.append(leaf(photos[destination + (forward ? 0 : 1)], forward ? 'left' : 'right'));
      sheet.append(front, reverse);
      const old = leaves.children[forward ? 1 : 0];
      old.replaceWith(leaf(photos[destination + (forward ? 1 : 0)], forward ? 'right' : 'left'));
      leaves.append(sheet);
      animation = sheet.animate([
        { transform: 'rotateY(0deg)' },
        { transform: 'rotateY(' + (-direction * 180) + 'deg)' }
      ], { duration: 650, easing: 'cubic-bezier(.42,.05,.22,1)', fill: 'forwards' });
    }
    flipping = animation;
    controls();
    try {
      await animation.finished;
    } catch {
      return;
    }
    if (flipping !== animation) return;
    flipping = undefined;
    index = destination;
    render();
  }

  back.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  book.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    turn(event.key === 'ArrowRight' ? 1 : -1);
  });
  book.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) touch = { x: event.clientX, y: event.clientY, id: event.pointerId };
  });
  window.addEventListener('pointerup', event => {
    if (!touch || touch.id !== event.pointerId) return;
    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    touch = undefined;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.35) turn(dx < 0 ? 1 : -1);
  });
  window.addEventListener('pointercancel', () => { touch = undefined; });
  compact.addEventListener('change', () => {
    flipping?.cancel();
    flipping = undefined;
    index -= index % stride();
    render();
  });
  render();
}
