// A household may be selected individually while sharing one building marker.
export function sameSpot(a, b) {
  if (!a || !b) return false;
  const home = p => ['home', 'resident'].includes(p.type);
  if (home(a) && home(b)) return Boolean(a.buildingId && a.buildingId === b.buildingId);
  return a.type === b.type && a.id != null && a.id === b.id;
}

export function sparkleSpot(element) {
  element.querySelector('.spot-sparkles')?.remove();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const burst = document.createElement('span');
  burst.className = 'spot-sparkles';
  burst.setAttribute('aria-hidden', 'true');
  element.append(burst);
  const particles = 9;
  for (let i = 0; i < particles; i++) {
    const star = document.createElement('span');
    star.className = 'spot-sparkle';
    star.textContent = '✦';
    burst.append(star);
    const angle = i / particles * Math.PI * 2;
    const x = Math.cos(angle) * (element.offsetWidth / 2 + 20);
    const y = Math.sin(angle) * 52;
    const animation = star.animate([
      {transform:'translate(-50%, -50%) scale(.15) rotate(0deg)', opacity:0},
      {transform:`translate(calc(-50% + ${x*.55}px), calc(-50% + ${y*.55}px)) scale(1.15) rotate(60deg)`, opacity:1, offset:.3},
      {transform:`translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(.2) rotate(140deg)`, opacity:0},
    ], {duration:1000,delay:(i%3)*45,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
    if (i === particles - 1) animation.onfinish = () => burst.remove();
  }
}
