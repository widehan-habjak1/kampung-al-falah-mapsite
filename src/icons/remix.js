// Official Remix Icon SVGs, bundled locally. https://remixicon.com
import search from "remixicon/icons/System/search-2-line.svg?raw";
import enter from "remixicon/icons/Arrows/corner-down-left-line.svg?raw";
import arrowUpRight from "remixicon/icons/Arrows/arrow-right-up-line.svg?raw";
import home from "remixicon/icons/Buildings/home-4-line.svg?raw";
import building from "remixicon/icons/Buildings/building-2-line.svg?raw";
import community from "remixicon/icons/Buildings/community-line.svg?raw";
import map from "remixicon/icons/Map/map-2-line.svg?raw";
import heart from "remixicon/icons/Health & Medical/heart-line.svg?raw";
import close from "remixicon/icons/System/close-line.svg?raw";
import add from "remixicon/icons/System/add-line.svg?raw";
import subtract from "remixicon/icons/System/subtract-line.svg?raw";
import navigation from "remixicon/icons/Map/navigation-fill.svg?raw";
import focus from "remixicon/icons/Design/focus-3-line.svg?raw";
import info from "remixicon/icons/System/information-line.svg?raw";
import eye from "remixicon/icons/System/eye-line.svg?raw";
import mouse from "remixicon/icons/Device/mouse-line.svg?raw";
import scroll from "remixicon/icons/Arrows/expand-up-down-line.svg?raw";
import rotate from "remixicon/icons/Arrows/drag-move-2-line.svg?raw";
import loading from "remixicon/icons/System/loader-4-line.svg?raw";
import sun from "remixicon/icons/Weather/sun-line.svg?raw";
import moon from "remixicon/icons/Weather/moon-line.svg?raw";
import rain from "remixicon/icons/Weather/rainy-line.svg?raw";
const icons = {
  search,
  enter,
  arrowUpRight,
  home,
  building,
  community,
  map,
  heart,
  close,
  add,
  subtract,
  navigation,
  focus,
  info,
  eye,
  mouse,
  scroll,
  rotate,
  loading,
  sun,
  moon,
  rain,
};
export function remixIcon(name) {
  const svg = icons[name];
  if (!svg) throw new Error(`Unknown Remix Icon: ${name}`);
  return svg.replace("<svg ", '<svg aria-hidden="true" focusable="false" ');
}
