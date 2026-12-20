import { buildingQuip, buildingTag } from "./buildingQuips.js";
import { loadSingilBlocks, blockView, blockShell, BLOCK_SETS, mergeBlockSets } from "./singilBlocks.js";
import { laneFeature, westFeature, westRow, loadLane, loadPaving } from "./singilLane.js";
import { loadStreetscape, applyDetailLevel } from "./singilStreetscape.js";
import { remainingShopGeometry } from "./mosqueAnnex.js";
import { hitsMosque, loadMosque, MOSQUE_HEIGHT } from "./mosqueBlender.js";
import { SINGIL_ID, SINGIL_HEIGHT } from "./singilModel.js";
import { TIMES_SQUARE_ID, TIMES_SQUARE_HEIGHT } from "./timesSquareModel.js";
import { isKbriBuilding, KBRI_MODEL_HEIGHT_M } from "./kbriModel.js";
import {
  ASSEMBLY_SPOT,
  assemblyFeatures,
  ASSEMBLY_REPLACED_IDS,
  isAssemblyBuilding,
} from "./assemblyModel.js";
import {
  stationEastFeatures,
  STATION_EAST_REPLACED_IDS,
  isStationEastBuilding,
} from "./stationEastModel.js";
import { DISTRICT_BOUNDARY, inDistrict } from "./districtCoverage.js";
import { remixIcon } from "../icons/remix.js";
import {
  buildingRenderDecision,
  vworldBasemap,
} from "./buildingRenderPolicy.js";
import {
  uniqueBuildingFeatures,
  mapReferenceLinks,
  locationReview,
} from "./locationAudit.js";
import { createDiorama } from "./diorama.js";
import { createMapLoading } from "./mapLoading.js";
import { createSpotCamera } from "./spotCamera.js";
import { buildingDiscs, clearViewBearing } from "./viewBearing.js";
import { environmentAt } from "./environment.js";
import { withYeouidoPark, YEOUIDO_SPOT } from "./yeouidoPark.js";
import { withSaetgang, SAETGANG_SPOT } from "./saetgang.js";
import schoolGrounds from "./schoolGrounds.json" with { type: "json" };
import {
  BUILDING_COLORS,
  buildingAppearance,
  matchSpotBuilding,
  matchSchoolBuilding,
  containsBuilding,
  buildingCategory,
  estimatedDisplayHeight,
} from "./buildingStyle.js";
import { sameSpot, sparkleSpot } from "./spotSelection.js";
import { createMosqueFloor, MOSQUE_PLAN } from "./mosqueModel.js";
import { createRoadRouter } from "./roadRoutes.js";
import { setLabelVisible, setLabelCompact } from "./labelVisibility.js";
import * as maplibregl from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
maplibregl.setWorkerUrl(mapWorkerUrl);
import * as THREE from "three";
import { normalizeBuildingSurveys, createSurveyMesh } from "./surveyModels.js";
import { mountKakaoMap } from "./kakaoMap.js";
import {
  placeCategory,
  placeDisplayName,
  placeHoverLabel,
  placeIcon,
} from "./placeIcons.js";
import {
  createPhotoMosque,
  hasDedicatedExterior,
  disposeBuilding,
} from "./assumedModels.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  CENTER,
  BOUNDS,
  mosque,
  facilityTips,
  neighborhoodFacilities,
} from "../data.js";
import coverage from "../mapCoverage.json";
import { YEONGDEUNGPO_STATION, isStationBuilding } from "./stationModel.js";
import { createDetailMotion, createSpotJourney } from "./spotMotion.js";
import {
  inFacadePilot,
  facadeProfile,
  facadePhotoMatch,
  facadeNativeMatch,
  loadFacadeObservations,
} from "./facadeStyle.js";
import {
  normalizeResidents,
  publicResidents,
  canShowExactResident as hasResidentConsent,
  visibleMapSpot,
  residentRoute,
  smoothPath,
  residentSearchText,
  validCoordinates,
  groupHomes,
  residentStats,
  residentKawasan,
} from "../residents.js";
/** World-minus-district polygon: rectangle with the district's outer rings as holes. */
function outsideDistrictMask(geometry) {
  const polys =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const frame = [
    [125.5, 36.5],
    [128.5, 36.5],
    [128.5, 38.6],
    [125.5, 38.6],
    [125.5, 36.5],
  ];
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "MultiPolygon",
      coordinates: [
        [frame, ...polys.map((rings) => rings[0])],
        // Enclaves inside the district are outside it too.
        ...polys.flatMap((rings) => rings.slice(1).map((r) => [r])),
      ],
    },
  };
}

export function mountKampungMap(root) {
  const PLACEHOLDER_VOLUME = "#e4e2d8";
  const pageLoading = createMapLoading();
  let initialDataReady = false,
    loadingFramePending = false,
    cancelLoadingRender = () => {},
    requestedMapMode = null;
  function miniatureComplete() {
    return (
      initialDataReady &&
      miniatureReady &&
      !miniatureBuilding &&
      renderedMiniatureVersion === miniatureVersion
    );
  }
  function revealLoadedMap() {
    if (
      !pageLoading.active ||
      requestedMapMode ||
      !initialDataReady ||
      loadingFramePending ||
      destroyed
    )
      return;
    const ready =
      activeMapMode === "kakao"
        ? Boolean(kakaoBridge)
        : // Stay covered until the whole 3D miniature (with Blender models) is built.
          miniatureComplete();
    if (!ready) return;
    loadingFramePending = true;
    const mode = activeMapMode,
      generation = pageLoading.generation;
    const finish = () =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (destroyed || generation !== pageLoading.generation) return;
          loadingFramePending = false;
          if (
            mode === activeMapMode &&
            (mode === "kakao" || miniatureComplete())
          )
            pageLoading.ready(generation);
          else revealLoadedMap();
        }),
      );
    if (mode === "kakao")
      cancelLoadingRender = kakaoBridge.whenRendered(finish);
    else {
      // Reveal once the map is idle (3D drawn, tiles in), or after 3 s at most:
      // animated layers can keep the map from ever reporting idle.
      let done = false;
      const once = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        map.off("idle", once);
        finish();
      };
      const timer = setTimeout(once, 3000);
      map.once("idle", once);
      cancelLoadingRender = () => {
        done = true;
        clearTimeout(timer);
        map.off("idle", once);
      };
      map.triggerRepaint();
    }
  }
  let kakaoBridge,
    activeMapMode = "three",
    kakaoLoading = false;
  const placeRegistry = new Map();
  const officialFootprints = new Map();
  let homeFootprints = [];
  let hasSpotSelection = false,
    transientSpot = null;
  let roadRouter = null,
    routerUpgraded = false,
    startRouting = () => {};
  let residentBuildingIds = new Set(),
    officialHovered = null;
  let officialOutlineFeatures = [];
  const buildingViews = new Map();
  let buildingStats = null;
  let diorama,
    miniatureVersion = 0,
    renderedMiniatureVersion = -1;
  let miniatureBuilding = false,
    miniatureReady = false;
  let miniatureParks = [],
    miniatureParcels = [],
    miniatureRoads = [],
    miniatureRoutes = [];
  const buildingColor = (id) =>
    buildingViews.get(id)?.properties.categoryColor || BUILDING_COLORS.other;
  const residentColor = [
    "case",
    ["==", ["get", "category"], "apartment"],
    BUILDING_COLORS.apartment,
    ["boolean", ["feature-state", "resident"], false],
    BUILDING_COLORS.home,
    ["coalesce", ["get", "categoryColor"], BUILDING_COLORS.other],
  ];
  const volumeHeight = [
    "case",
    ["boolean", ["get", "customModel"], false],
    0,
    ["coalesce", ["get", "renderHeightM"], 0],
  ];
  let buildingSurveys = [],
    assumedBuildings = [],
    officialOutlineCount = 0,
    showDemoModels = false,
    outsideResidentMarker;
  let destroyed = false;
  const requests = new AbortController();
  // Pitch/bearing match the 3D mode's settle animation, so the start is still.
  const SINGIL_VIEW = {
    center: mosque.coords,
    zoom: 15.8,
    pitch: 48,
    bearing: -35,
  };
  // Start every startup download at once instead of one after another; the
  // map "load" handler awaits these responses in the order it needs them.
  const early = Object.fromEntries(
    [
      ["context", "korean-context.json"],
      ["roads", "korean-roads.geojson"],
      ["surveys", "building-surveys.geojson"],
      ["assumptions", "building-assumptions.geojson"],
      ["outlines", "building-outlines.geojson"],
      ["parcels", "singil-parcels.geojson"],
    ].map(([key, file]) => {
      const response = fetch(`${import.meta.env.BASE_URL}data/${file}`, {
        signal: requests.signal,
      });
      response.catch(() => {});
      return [key, response];
    }),
  );
  const eventCleanup = new AbortController();
  let toastTimer;
  const $ = (s) => root.querySelector(s);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const detailMotion = createDetailMotion($("#detail"), {
    reduced: () => reducedMotion.matches,
  });
  const spotJourney = createSpotJourney();
  // Korean by default: the map is exhibited at a Korean department showcase.
  let lang = "ko",
    selected = mosque,
    weather = null;
  let solarDaily = null,
    lightingMode = "auto",
    lightingFrame = 0;
  let lightingState = environmentAt();
  let facilities = [...neighborhoodFacilities],
    residents = [],
    markers = [];
  let localResidentSeed = null,
    localResidentDetails = false,
    importedResidentSession = null,
    residentHomes = [],
    placingResident = null,
    placementPreview = null;
  const visibility = {
    mosque: true,
    warga: true,
    apartment: true,
    school: true,
    facility: true,
    park: true,
  };
  /** Legend rows (Figma Panel/Explore) → marker categories from placeCategory(). */
  const markerLayer = (entry) => {
    if (entry.type === "resident") return "warga";
    const category = entry.marker.getElement().dataset.category;
    if (category === "mosque") return "mosque";
    if (category === "school") return "school";
    if (category === "park") return "park";
    return entry.type === "mosque" ? "mosque" : "facility";
  };
  const words = {
    id: {
      community: "DEKAT DI PETA, DEKAT DI HATI",
      title: "Satu kampung.<br>Banyak cerita.",
      intro:
        "Jelajahi rumah, tempat, dan kehidupan di sekitar Masjid Al-Falah.",
      explore: "JELAJAHI KAWASAN",
      all: "Seluruh Yeongdeungpo-gu",
      layers: "TAMPILKAN DI PETA",
      masjid: "Masjid",
      warga: "Rumah warga",
      facilities: "Fasilitas umum",
      parks: "Taman & alam",
      together: "Rumah untuk kita semua.",
      waiting:
        "Data warga KAF akan segera hadir. Kampung ini tumbuh bersama kita.",
      data: "Tentang data kampung",
      made: "Dibangun untuk kebersamaan",
      map: "Peta interaktif",
      welcome: "Selamat datang di kampung kita.",
      view: "Tampilan peta",
      interior: "Lihat Masjid",
      demo: "Model berdasarkan denah dan foto pengguna · tinggi masih asumsi",
      drag: "Drag untuk menjelajah",
      zoom: "Scroll untuk zoom",
      rotate: "Klik kanan + drag untuk putar",
      footer: "Sebuah peta, sejuta silaturahmi.",
      sources: "Sumber & akurasi data",
      interiorDemo: "INTERIOR · DENAH PENGGUNA",
      interiorNote:
        "Denah dari pengguna · tinggi total 5 m masih asumsi. Drag untuk memutar, scroll untuk zoom.",
      interiorFloor1: "Lantai 1 · Ruang salat",
      interiorFloor2: "Lantai 2 · Ruang komunitas",
      interiorTop: "Lihat denah",
    },
    ko: {
      community: "지도에서 가깝게, 마음은 더 가깝게",
      title: "하나의 동네.<br>다양한 이야기.",
      intro: "알팔라 마스지드 주변의 집, 장소, 일상을 둘러보세요.",
      explore: "동네 둘러보기",
      all: "영등포구 전체",
      layers: "지도 표시",
      masjid: "마스지드",
      warga: "주민 주택",
      facilities: "주요 시설",
      parks: "공원과 자연",
      together: "우리 모두의 집.",
      waiting: "KAF 주민 데이터가 곧 추가됩니다. 함께 동네를 채워갑니다.",
      data: "동네 데이터 안내",
      made: "함께하는 공동체를 위해",
      map: "인터랙티브 지도",
      welcome: "우리 동네에 오신 것을 환영합니다.",
      view: "지도 보기",
      interior: "마스지드 내부 보기",
      demo: "사용자 도면·사진 기반 모델 · 높이는 가정입니다",
      drag: "드래그로 이동",
      zoom: "휠로 확대·축소",
      rotate: "우클릭 + 드래그로 회전",
      footer: "하나의 지도, 수많은 연결.",
      sources: "출처 및 데이터 정확도",
      interiorDemo: "내부 · 사용자 제공 도면",
      interiorNote:
        "사용자 도면 기반 · 전체 높이 5m는 가정입니다. 드래그로 회전, 휠로 확대하세요.",
      interiorFloor1: "1층 · 예배실",
      interiorFloor2: "2층 · 커뮤니티 공간",
      interiorTop: "평면도 보기",
    },
    en: {
      community: "CLOSER ON THE MAP, CLOSER AT HEART",
      title: "One neighborhood.<br>Many stories.",
      intro:
        "Explore the homes, places, and everyday life around Al-Falah Mosque.",
      explore: "EXPLORE THE NEIGHBORHOOD",
      all: "All Yeongdeungpo-gu",
      layers: "MAP LAYERS",
      masjid: "Mosque",
      warga: "Residents’ homes",
      facilities: "Public facilities",
      parks: "Parks & nature",
      together: "A home for all of us.",
      waiting: "KAF resident data is coming. Our neighborhood grows together.",
      data: "About community data",
      made: "Made for togetherness",
      map: "Interactive map",
      welcome: "Welcome to our neighborhood.",
      view: "Map view",
      interior: "Explore the mosque",
      demo: "Model based on user plans and photographs · assumed height",
      drag: "Drag to explore",
      zoom: "Scroll to zoom",
      rotate: "Right-click + drag to rotate",
      footer: "One map. Countless connections.",
      sources: "Sources & data accuracy",
      interiorDemo: "INTERIOR · USER-SUPPLIED PLANS",
      interiorNote:
        "User-supplied plans · total height still assumed at 5 m. Drag to orbit, scroll to zoom.",
      interiorFloor1: "Floor 1 · Prayer hall",
      interiorFloor2: "Floor 2 · Community rooms",
      interiorTop: "Plan view",
    },
  };
  const t = (id, ko, en) => ({ id, ko, en })[lang];
  function toast(s) {
    $("#toast").textContent = s;
    $("#toast").style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("#toast").style.display = "none"), 4500);
  }
  const baseSource = vworldBasemap(import.meta.env.VITE_VWORLD_API_KEY);
  const map = new maplibregl.Map({
    container: $("#map"),
    style: {
      version: 8,
      glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
      sources: baseSource ? { base: baseSource } : {},
      layers: [
        {
          id: "ground",
          type: "background",
          paint: { "background-color": "#f4f4ee" },
        },
        ...(baseSource
          ? [
              {
                id: "base",
                type: "raster",
                source: "base",
                paint: { "raster-opacity": 1, "raster-saturation": 0 },
              },
            ]
          : []),
      ],
    },
    // Open on Singil-dong, centred on Masjid Al-Falah.
    ...SINGIL_VIEW,
    maxBounds: coverage.navigationBounds,
    minZoom: 12,
    maxZoom: 20,
    // Retina screens render ~44% fewer pixels at 1.5×; MSAA keeps edges clean.
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
    canvasContextAttributes: { antialias: true },
    cancelPendingTileRequestsWhileZooming: false,
    maxTileCacheZoomLevels: 3,
  });
  // Dev-only handle for headless visual checks.
  if (import.meta.env?.DEV) {
    window.__kafMap = map;
    window.__kafViews = buildingViews;
  }
  map.scrollZoom.setWheelZoomRate(1 / 700);
  const spotCamera = createSpotCamera(map, () => reducedMotion.matches);
  let spotSelectionVersion = 0;
  // Defer until delegated building handlers have had a chance to select a spot.
  map.on("click", () => {
    const version = spotSelectionVersion;
    if (placingResident || !hasSpotSelection || activeMapMode !== "three")
      return;
    queueMicrotask(() => {
      if (!destroyed && version === spotSelectionVersion) closeSpot();
    });
  });
  map.scrollZoom.setZoomRate(1 / 150);
  map.addControl(
    new maplibregl.ScaleControl({ maxWidth: 90, unit: "metric" }),
    "bottom-left",
  );
  function moveCamera(view) {
    spotCamera.cancel();
    map.stop().flyTo(view);
    if (activeMapMode === "kakao") kakaoBridge?.move(view);
  }
  function setMapMode(mode) {
    if (
      mode === activeMapMode &&
      root.dataset.mapMode === mode &&
      !requestedMapMode
    )
      return;
    if (requestedMapMode !== mode) {
      cancelLoadingRender();
      loadingFramePending = false;
      pageLoading.start();
      requestedMapMode = mode;
    }
    spotCamera.cancel();
    if (mode === "kakao" && !kakaoBridge) {
      bootKakao();
      return;
    }
    requestedMapMode = null;
    if (hasSpotSelection) closeSpot({ restore: false });
    const kakaoView =
      mode === "kakao"
        ? {
            center: map.getCenter().toArray(),
            zoom: map.getZoom(),
            duration: 0,
          }
        : null;
    if (mode !== "kakao" && activeMapMode === "kakao" && kakaoBridge)
      map.jumpTo({ ...kakaoBridge.view(), pitch: 54, bearing: -25 });
    activeMapMode = mode;
    root.dataset.mapMode = mode;
    $("#kakao-map").hidden = mode !== "kakao";
    $("#map").style.display = mode === "three" ? "block" : "none";
    $("#kakao-mode").setAttribute("aria-pressed", String(mode === "kakao"));
    $("#gis-mode").setAttribute("aria-pressed", String(mode === "three"));
    $(".view-badge b").textContent = mode === "kakao" ? "Kakao 2D" : "3D GIS";
    $("#tilt").textContent = mode === "kakao" ? "3D" : "2D";
    $("#kakao-status").textContent =
      mode === "kakao" ? "Kakao Maps · 2D" : "GIS · Three.js";
    updateSurveyUI();
    if (mode === "kakao") {
      kakaoBridge.relayout();
      kakaoBridge.move(kakaoView);
    } else {
      map.resize();
      if (mode === "three") {
        updateMiniature();
        map.easeTo({ pitch: 48, bearing: -35, duration: 900 });
      }
      map.triggerRepaint();
    }
    revealLoadedMap();
  }
  async function bootKakao() {
    if (kakaoLoading || kakaoBridge || destroyed) return;
    kakaoLoading = true;
    $("#kakao-status").textContent = "Kakao 연결 중…";
    try {
      const bridge = await mountKakaoMap($("#kakao-map"), {
        center: CENTER,
        signal: requests.signal,
        onSelect: (p) => {
          if (placingResident) return;
          showDetail(p);
        },
      });
      if (destroyed) {
        bridge.destroy();
        return;
      }
      kakaoBridge = bridge;
      bridge.setLanguage(lang);
      for (const p of placeRegistry.values()) bridge.addPlace(p);
      bridge.setHomeFootprints(homeFootprints);
      bridge.setRoutes(miniatureRoutes);
      for (const [key, value] of Object.entries(visibility))
        bridge.setVisibility(key, value);
      bridge.selectSpot(hasSpotSelection ? selected : null);
      if (activeMapMode === "kakao")
        $("#kakao-status").textContent = "Kakao Maps · 2D";
      if (requestedMapMode === "kakao") setMapMode("kakao");
    } catch (error) {
      if (!destroyed) {
        if (requestedMapMode === "kakao") {
          requestedMapMode = null;
          pageLoading.failed();
        }
        const message =
          error.message === "missing-key"
            ? "Kakao 환경변수 미반영 · 개발 서버 재시작 필요"
            : `Kakao SDK 연결 실패 · JavaScript 키 / SDK 도메인 ${location.origin} 등록 확인 · 버튼으로 재시도`;
        $("#kakao-mode").title = message;
        $("#kakao-status").textContent = message;
      }
    } finally {
      kakaoLoading = false;
      revealLoadedMap();
    }
  }
  $("#kakao-mode").onclick = () => setMapMode("kakao");
  $("#gis-mode").onclick = () => setMapMode("three");
  let blenderMosque, laneModel, singilBlocks;
  let mosqueLayer,
    mosqueMesh,
    ring,
    natureGroup,
    rainPoints,
    residentModelGroup,
    mosqueSurveyGroup,
    assumedResidentGroup;
  const coordinate = maplibregl.MercatorCoordinate.fromLngLat(CENTER, 0),
    unit = coordinate.meterInMercatorCoordinateUnits();
  function box(scene, w, h, d, x, y, z, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 }),
    );
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  function createMosque() {
    const g = new THREE.Group();
    box(g, 13, 7.6, 17, 0, 3.8, 0, "#ddd5be");
    box(g, 13.6, 0.6, 17.6, 0, 7.9, 0, "#075c54");
    box(g, 13.7, 0.5, 2, 0, 4, -8, "#c5b573");
    for (let floor = 0; floor < 2; floor++)
      for (let i = 0; i < 5; i++) {
        box(
          g,
          1.6,
          2.2,
          0.13,
          -4.7 + i * 2.35,
          1.8 + floor * 3.4,
          -8.56,
          "#39766e",
        );
        box(
          g,
          0.08,
          2.2,
          0.2,
          -4.7 + i * 2.35,
          1.8 + floor * 3.4,
          -8.7,
          "#d4ccb6",
        );
      }
    box(g, 2.1, 3, 0.15, 0, 1.5, -8.75, "#1d544c");
    box(g, 14, 0.25, 3, 0, 0.15, -9, "#acbda6");
    return g;
  }
  const mapHost = root.querySelector(".map-host") || root;
  const mapIsShown = () =>
    !document.hidden && getComputedStyle(mapHost).visibility !== "hidden";
  mosqueLayer = {
    id: "mosque-three",
    type: "custom",
    renderingMode: "3d",
    onAdd(map, gl) {
      this.map = map;
      this.camera = new THREE.Camera();
      this.scene = new THREE.Scene();
      this.ambient = new THREE.HemisphereLight(0xfffcf1, 0xa5b394, 1.65);
      this.scene.add(this.ambient);
      const sun = new THREE.DirectionalLight(0xffedce, 2.8);
      sun.position.set(-350, 800, -450);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 2600;
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.12;
      sun.shadow.radius = 2;
      this.sun = sun;
      this.scene.add(sun, sun.target);
      diorama = createDiorama(CENTER, BOUNDS, {
        administrativeBoundary: DISTRICT_BOUNDARY.features[0].geometry,
      });
      this.scene.add(diorama.root);
      if (import.meta.env.DEV && new URLSearchParams(location.search).get("blenderProbe") === "1") {
        const root = diorama.root;
        import("./blenderProbe.js")
          .then(({ attachProbe }) => attachProbe(root, CENTER, requests.signal, () => map.triggerRepaint()))
          .catch((error) => console.error("PKAF probe failed", error));
      }
      diorama.setNature(miniatureParks);
      diorama.setRoads(miniatureRoads);
      diorama.setGround(miniatureParcels);
      diorama.setRoutes(miniatureRoutes);
      mosqueMesh = createMosque();
      mosqueMesh.rotation.y = 0.4;
      this.scene.add(mosqueMesh);
      mosqueSurveyGroup = new THREE.Group();
      this.scene.add(mosqueSurveyGroup);
      natureGroup = new THREE.Group();
      this.scene.add(natureGroup);
      residentModelGroup = new THREE.Group();
      this.scene.add(residentModelGroup);
      assumedResidentGroup = new THREE.Group();
      this.scene.add(assumedResidentGroup);
      const rainGeometry = new THREE.BufferGeometry();
      const drops = new Float32Array(450);
      for (let i = 0; i < 150; i++) {
        drops[i * 3] = (Math.random() - 0.5) * 180;
        drops[i * 3 + 1] = Math.random() * 80;
        drops[i * 3 + 2] = (Math.random() - 0.5) * 180;
      }
      rainGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(drops, 3),
      );
      rainPoints = new THREE.Points(
        rainGeometry,
        new THREE.PointsMaterial({
          color: 0x91b9be,
          size: 0.3,
          transparent: true,
          opacity: 0.55,
        }),
      );
      this.scene.add(rainPoints);
      ring = new THREE.Mesh(
        new THREE.RingGeometry(15, 16.2, 64),
        new THREE.MeshBasicMaterial({
          color: 0xd5b744,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.5,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.25;
      this.scene.add(ring);
      this.renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      this.renderer.autoClear = false;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      // Shadows are re-rendered only when something that casts them changes
      // (see render); otherwise every frame drew the whole scene twice.
      this.renderer.shadowMap.autoUpdate = false;
      this.shadowKey = "";
      this.shadowFrames = 0;
      // Neutral preserves material chroma better under the stronger key light.
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      this.renderer.toneMappingExposure = 0.95;
      applyEnvironment(lightingState);
    },
    render(gl, matrix) {
      if (activeMapMode !== "three") return;
      const scale = unit;
      const m = new THREE.Matrix4().fromArray(
        matrix.defaultProjectionData?.mainMatrix || matrix,
      );
      const local = new THREE.Matrix4()
        .makeTranslation(coordinate.x, coordinate.y, coordinate.z)
        .scale(new THREE.Vector3(scale, -scale, scale))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      this.camera.projectionMatrix = m.multiply(local);
      natureGroup.visible = false;
      if (diorama) {
        diorama.nature.visible = visibility.park;
        diorama.buildings.visible = visibility.warga;
        diorama.routes.visible = visibility.warga;
        const center = maplibregl.MercatorCoordinate.fromLngLat(
          map.getCenter(),
        );
        const radius = Math.max(
          180,
          Math.min(2100, 500 * 2 ** (17 - map.getZoom())),
        );
        // Snap the shadow frustum to a grid so panning reuses the shadow map.
        const grid = radius * 0.2;
        const cx =
            Math.round((center.x - coordinate.x) / unit / grid) * grid,
          cz = Math.round((center.y - coordinate.y) / unit / grid) * grid;
        this.sun.position.set(
          cx + lightingState.sunX,
          lightingState.sunY,
          cz + lightingState.sunZ,
        );
        this.sun.target.position.set(cx, 0, cz);
        if (Math.abs((this.shadowRadius || 0) - radius) > radius * 0.1) {
          Object.assign(this.sun.shadow.camera, {
            left: -radius,
            right: radius,
            top: radius,
            bottom: -radius,
          });
          this.sun.shadow.camera.updateProjectionMatrix();
          this.shadowRadius = radius;
        }
      }
      residentModelGroup.visible = visibility.warga;
      rainPoints.visible = lightingState.rain > 0;
      if (rainPoints.visible) {
        const a = rainPoints.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
          a.array[i * 3 + 1] -= 0.45;
          if (a.array[i * 3 + 1] < 0) a.array[i * 3 + 1] = 80;
        }
        a.needsUpdate = true;
      }
      ring.scale.setScalar(1 + Math.sin(performance.now() / 650) * 0.035);
      mosqueMesh.visible = visibility.mosque && showDemoModels;
      if (laneModel) {
        laneModel.visible = visibility.warga && !showDemoModels;
        if (laneModel.visible) applyDetailLevel(laneModel, map.getZoom());
      }
      mosqueSurveyGroup.visible = visibility.mosque && !showDemoModels;
      assumedResidentGroup.visible = visibility.warga;
      ring.visible = false;
      this.renderer.resetState();
      // MapLibre owns canvas resizing. Keep Three's cached viewport in sync:
      // the shadow pass restores it after rendering into its shadow target.
      // setSize() would resize the shared canvas and interfere with MapLibre.
      const pixelRatio = this.renderer.getPixelRatio();
      this.renderer.setViewport(
        0,
        0,
        gl.drawingBufferWidth / pixelRatio,
        gl.drawingBufferHeight / pixelRatio,
      );
      const shadowKey = [
        this.sun.position.x,
        this.sun.position.y,
        this.sun.position.z,
        this.shadowRadius,
        Math.round(map.getZoom() * 2),
        this.renderer.info.memory.geometries,
        JSON.stringify(visibility),
        showDemoModels,
        hasSpotSelection,
      ].join("|");
      if (shadowKey !== this.shadowKey || ++this.shadowFrames > 90) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowKey = shadowKey;
        this.shadowFrames = 0;
      }
      const geometriesBefore = this.renderer.info.memory.geometries;
      this.renderer.render(this.scene, this.camera);
      // New meshes were uploaded in this frame: draw once more so they cast shadows.
      if (this.renderer.info.memory.geometries !== geometriesBefore)
        this.map.triggerRepaint();
      // Ambient animations (spot pulse, rain) run at ~30 fps, and not at all
      // while the map is hidden behind the Agenda/Rekomendasi pages.
      const animating =
        diorama?.animateSpot(performance.now()) || rainPoints.visible;
      if (animating && !this.repaintQueued && mapIsShown()) {
        this.repaintQueued = true;
        setTimeout(() => {
          this.repaintQueued = false;
          if (!destroyed) this.map.triggerRepaint();
        }, 33);
      }
    },
  };
  function addNature(parks) {
    const month = Number(
      new Intl.DateTimeFormat("en", {
        timeZone: "Asia/Seoul",
        month: "numeric",
      }).format(new Date()),
    );
    const color =
      month >= 9 && month <= 11
        ? "#b39a4f"
        : month < 3 || month === 12
          ? "#a5b5a7"
          : month < 6
            ? "#91b38b"
            : "#588d70";
    parks.slice(0, 35).forEach((f) => {
      let pts =
        f.geometry.type === "Polygon"
          ? f.geometry.coordinates[0]
          : f.geometry.type === "MultiPolygon"
            ? f.geometry.coordinates[0][0]
            : [];
      for (let i = 0; i < Math.min(pts.length - 1, 4); i++) {
        const c = maplibregl.MercatorCoordinate.fromLngLat(pts[i]);
        const tree = new THREE.Group();
        tree.position.set(
          (c.x - coordinate.x) / unit,
          0,
          (c.y - coordinate.y) / unit,
        );
        box(tree, 0.5, 3, 0.5, 0, 1.5, 0, "#857254");
        const canopy = new THREE.Mesh(
          new THREE.IcosahedronGeometry(2.8, 1),
          new THREE.MeshStandardMaterial({ color, roughness: 1 }),
        );
        canopy.position.y = 4;
        tree.add(canopy);
        natureGroup.add(tree);
      }
    });
  }
  function featureCollection(features) {
    return { type: "FeatureCollection", features };
  }
  function marker(p) {
    if (!visibleMapSpot(p)) return null;
    placeRegistry.set(p.id, p);
    kakaoBridge?.addPlace(p);
    const el = document.createElement("button");
    setLabelVisible(el, false);
    el.className =
      "poi " +
      (p.type === "mosque"
        ? "masjid-marker"
        : p.type === "home"
          ? "resident-marker"
          : "");
    const icon = document.createElement("i");
    el.dataset.category = placeCategory(p);
    el.title = placeHoverLabel(p, lang);
    icon.innerHTML = placeIcon(placeCategory(p), p);
    const label = markerLabel(p);
    if (p.coordinateSource?.precision === "site")
      el.classList.add("provisional-marker");
    const name = document.createElement("span");
    name.className = "place-name";
    name.textContent = label;
    el.append(icon, name);
    setLabelCompact(el, map.getZoom());
    el.setAttribute("aria-label", label);
    if (["home", "resident"].includes(p.type))
      el.dataset.homeKey = p.buildingId;
    el.onclick = (e) => {
      e.stopPropagation();
      if (placingResident) return;
      showDetail(p);
    };
    const m = new maplibregl.Marker({ element: el, anchor: "bottom" })
      .setLngLat(p.coords)
      .addTo(map);
    markers.push({
      marker: m,
      place: p,
      type:
        p.type === "home"
          ? "resident"
          : p.type === "building"
            ? "facility"
            : p.type,
    });
    return m;
  }
  map.on("load", async () => {
    map.addLayer(mosqueLayer);
    // 3D is built only inside Yeongdeungpo-gu: fade everything outside it
    // under a paper-coloured veil so the flat basemap reads as "out of scope".
    map.addSource("outside-district", {
      type: "geojson",
      data: outsideDistrictMask(DISTRICT_BOUNDARY.features[0].geometry),
    });
    map.addLayer(
      {
        id: "outside-district",
        type: "fill",
        source: "outside-district",
        paint: { "fill-color": "#ece7da", "fill-opacity": 0.86 },
      },
      "mosque-three",
    );
    map.addSource("district-boundary", {
      type: "geojson",
      data: DISTRICT_BOUNDARY,
    });
    map.addLayer(
      {
        id: "district-glow",
        type: "line",
        source: "district-boundary",
        paint: {
          "line-color": "#ffffff",
          "line-width": 14,
          "line-blur": 10,
          "line-opacity": 0.9,
        },
      },
      "mosque-three",
    );
    map.addLayer(
      {
        id: "district-boundary",
        type: "line",
        source: "district-boundary",
        paint: {
          "line-color": "#2f7d4a",
          "line-width": 2.2,
          "line-opacity": 0.85,
          "line-dasharray": [3, 2],
        },
      },
      "mosque-three",
    );
    marker(mosque);
    neighborhoodFacilities.forEach(marker);
    try {
      const response = await early.context;
      if (!response.ok) throw Error("Context unavailable");
      const data = await response.json();
      if (destroyed) return;
      let routeRoads = [],
        displayRoads = [];
      try {
        const streets = await early.roads;
        if (streets.ok) displayRoads = (await streets.json()).features;
        // The full routing network (outside the district too) is not needed
        // for the first view: route on display roads now, refine when it lands.
        routeRoads = displayRoads;
        // Started once the building data is in, so it does not compete for bandwidth.
        startRouting = () => fetch(
          `${import.meta.env.BASE_URL}data/korean-routing-roads.geojson`,
          { signal: requests.signal },
        )
          .then((network) => (network.ok ? network.json() : null))
          .then((network) => {
            if (!network || destroyed) return;
            roadRouter = createRoadRouter(network.features, CENTER);
            routerUpgraded = true;
            if (residentHomes.length) updateRouteLines();
          })
          .catch(() => {});
      } catch (error) {
        if (destroyed) return;
        console.warn("Detailed street network unavailable", error);
      }
      if (destroyed) return;
      if (!routerUpgraded) roadRouter = createRoadRouter(routeRoads, CENTER);
      miniatureRoads = displayRoads;
      diorama?.setRoads(miniatureRoads);
      try {
        // Singil-dong parcels fill the flat ground between buildings.
        const parcels = await early.parcels;
        if (parcels.ok)
          miniatureParcels = [
            ...(await parcels.json()).features,
            ...schoolGrounds.features,
          ];
      } catch (error) {
        if (!destroyed) console.warn("Parcel ground unavailable", error);
      }
      if (destroyed) return;
      diorama?.setGround(miniatureParcels);
      if (data.parks.length) {
        data.parks = withSaetgang(withYeouidoPark(data.parks));
        miniatureParks = data.parks;
        diorama?.setNature(miniatureParks);
        map.addSource("parks", {
          type: "geojson",
          data: featureCollection(data.parks),
        });
        map.addLayer(
          {
            id: "parks",
            type: "fill",
            source: "parks",
            paint: { "fill-color": "#a6b879", "fill-opacity": 0 },
          },
          "mosque-three",
        );
      }
      facilities = data.facilities
        .filter((f) => f.properties.name)
        .map((f) => ({
          id: f.id,
          type: f.properties.subclass === "park" ? "park" : "facility",
          name: f.properties["name:en"] || f.properties.name,
          ko: f.properties.name,
          coords: f.geometry.coordinates,
          amenity: f.properties.subclass,
          address: f.properties["addr:full"] || "",
          surveyId: f.properties.surveyId,
          source: f.properties.source,
        }));
      facilities = facilities.filter((p) => p.ko !== YEOUIDO_SPOT.ko);
      facilities.push(YEOUIDO_SPOT);
      marker(YEOUIDO_SPOT);
      facilities.push(SAETGANG_SPOT);
      marker(SAETGANG_SPOT);
      facilities = facilities.filter(
        (p) => p.id !== ASSEMBLY_SPOT.id && p.ko !== ASSEMBLY_SPOT.ko,
      );
      facilities.push(ASSEMBLY_SPOT);
      marker(ASSEMBLY_SPOT);
      const seen = new Set();
      facilities = facilities.filter((e) => {
        if (seen.has(e.name)) return false;
        seen.add(e.name);
        return true;
      });
      facilities
        .sort(
          (a, b) =>
            Math.hypot(a.coords[0] - CENTER[0], a.coords[1] - CENTER[1]) -
            Math.hypot(b.coords[0] - CENTER[0], b.coords[1] - CENTER[1]),
        )
        .slice(0, 11)
        .concat(
          facilities
            .filter((p) =>
              /시장|신길[1-4]동 주민센터|영등포본동주민센터|장훈고등학교/.test(
                p.ko,
              ),
            )
            .slice(0, 8),
        )
        .filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i)
        .forEach(marker);
      facilities.unshift(...neighborhoodFacilities);
      emitStats();
    } catch (e) {
      if (destroyed) return;
      $("#load-state").textContent = t(
        "Data bangunan gagal dimuat",
        "건물 데이터 로드 실패",
        "Building data unavailable",
      );
      toast(
        t(
          "Bangunan belum tersedia. Periksa koneksi.",
          "건물 데이터가 없습니다. 연결 상태를 확인하세요.",
          "Buildings unavailable. Check connection.",
        ),
      );
    }
    await loadBuildingSurveys();
    try {
      const response = await early.assumptions;
      if (response.ok) assumedBuildings = (await response.json()).features;
    } catch (error) {
      if (!destroyed) console.warn("Assumed models unavailable", error);
    }
    if (destroyed) return;
    await loadOfficialOutlines();
    if (destroyed) return;
    // Seconds the building data took: a rough measure of the connection.
    startRouting();
    // Decorative 3D models download after the building data, so they do not
    // compete with it on slow connections. Keep a single exterior through resident updates.
    const exterior = loadMosque(CENTER).then((model) => {
      if (destroyed) return disposeBuilding(model);
      blenderMosque = model;
      model.userData.setDaylight(lightingState.daylight);
      mosqueSurveyGroup.add(model);
    }).catch((error) => console.warn("Using GIS mosque fallback", error));
    const lane = loadLane(CENTER).catch(error => {
      if (!destroyed) console.warn("Using original GIS street", error);
    });
    // Each block set falls back to GIS on its own.
    const blocks = Promise.all(BLOCK_SETS.map(name =>
      loadSingilBlocks(name).catch(error => {
        if (!destroyed) console.warn(`Using original GIS blocks (${name})`, error);
      }),
    )).then(mergeBlockSets);
    const paving = loadPaving().catch(error => {
      if (!destroyed) console.warn("Using original GIS roads", error);
    });
    const furniture = loadStreetscape().catch(error => {
      if (!destroyed) console.warn("Street furniture unavailable", error);
    });
    const facades = loadFacadeObservations(requests.signal).catch(error => {
      if (!destroyed) console.warn("Using typology facade colours", error);
    });
    const models = Promise.all([exterior, lane, blocks, paving, furniture, facades]);
    // The loading cover stays until every model is in, so the miniature is
    // built exactly once with all of them.
    const loadedModels = await models;
    if (destroyed) return;
    applyBlenderModels(loadedModels);
    updateSurveyModels();
    if (destroyed) return;
    await initializeResidents();
    if (!destroyed) {
      loadResidents();
      initialDataReady = true;
      if (activeMapMode === "three") updateMiniature();
      revealLoadedMap();
    }
  });
  function applyBlenderModels([, street, district, roadSurface, streetscape]) {
    // Decorative layers only make sense on top of the Blender street.
    for (const layer of [roadSurface, streetscape]) {
      if (!layer) continue;
      if (street && blenderMosque && !destroyed) street.add(layer);
      else disposeBuilding(layer);
    }
    if (district && (!street || !blenderMosque || destroyed))
      district.scenes.forEach(disposeBuilding);
    if (street) {
      if (!blenderMosque || destroyed) disposeBuilding(street);
      else {
        laneModel = street;
        if (district) {
          singilBlocks = district;
          street.add(...district.scenes);
          district.setDaylight(lightingState.daylight);
        }
        street.userData.setDaylight(lightingState.daylight);
        mosqueLayer.scene.add(street);
      }
    }
    map.triggerRepaint();
  }
  function ensureSpotMarker(place) {
    if (transientSpot && !sameSpot(transientSpot.place, place)) {
      transientSpot.marker.remove();
      markers = markers.filter(
        (entry) => entry.marker !== transientSpot.marker,
      );
      placeRegistry.delete(transientSpot.place.id);
      kakaoBridge?.removePlace(transientSpot.place.id);
      transientSpot = null;
    }
    if (
      validCoordinates(place.coords) &&
      !markers.some((entry) => sameSpot(entry.place, place))
    ) {
      transientSpot = { place, marker: marker(place) };
    }
  }
  function syncSpotSelection(play = false, focus = play) {
    for (const entry of markers) {
      const element = entry.marker.getElement();
      const chosen = hasSpotSelection && sameSpot(entry.place, selected);
      element.dataset.selected = String(chosen);
      entry.marker.setOffset(
        chosen && activeMapMode === "three" ? [0, -44] : [0, 0],
      );
      element.style.zIndex = chosen ? "100" : "";
      if (chosen && play) sparkleSpot(element);
      if (!chosen) element.querySelector(".spot-sparkles")?.remove();
    }
    let litFeature = null;
    if (
      hasSpotSelection &&
      activeMapMode === "three" &&
      !(
        ["home", "resident"].includes(selected.type) &&
        !showsHomeBuilding(selected)
      )
    ) {
      const id =
        selected.type === "mosque"
          ? assumedBuildings.find((f) => f.properties.role === "mosque")
              ?.properties.id
          : selected.surveyId ||
            (selected.type === "resident"
              ? homeSurveyId(selected)
              : selected.properties?.id);
      litFeature =
        buildingViews.get(id) ||
        (validCoordinates(selected.coords)
          ? matchSpotBuilding([...buildingViews.values()], selected.coords) ||
            matchSchoolBuilding([...buildingViews.values()], selected)
          : null);
      const category =
        selected.type === "resident"
          ? "warga"
          : selected.type === "building"
            ? "facility"
            : selected.type;
      if (
        visibility[category] === false ||
        (litFeature?.properties?.lanePart && !visibility.warga)
      ) litFeature = null;
    }
    const block = litFeature?.properties.lanePart === "Singil"
      ? singilBlocks?.buildings.get(litFeature.properties.id) : null;
    diorama?.selectSpot(litFeature, {
      makeShell: block ? () => blockShell(block, laneModel.position) : null,
      sparkle: play,
      reduced: reducedMotion.matches,
    });
    root.dataset.selectedBuilding = litFeature?.properties.id || "";
    map.triggerRepaint();
    declutterMarkers();
    let footprintSpan = 0;
    let focusCenter = selected?.coords;
    if (litFeature) {
      const points = litFeature.geometry.coordinates.flat(
        litFeature.geometry.type === "Polygon" ? 1 : 2,
      );
      const xs = points.map(([x]) => x),
        ys = points.map(([, y]) => y);
      focusCenter = [
        (Math.max(...xs) + Math.min(...xs)) / 2,
        (Math.max(...ys) + Math.min(...ys)) / 2,
      ];
      footprintSpan = Math.max(
        (Math.max(...xs) - Math.min(...xs)) * 88000,
        (Math.max(...ys) - Math.min(...ys)) * 111000,
      );
    }
    if (focus && validCoordinates(selected?.coords)) {
      if (activeMapMode === "kakao")
        kakaoBridge?.move({ center: selected.coords, zoom: 17.5 });
      if (activeMapMode === "three")
        spotCamera.focus({
          center: focusCenter,
          zoom:
            selected.id === YEOUIDO_SPOT.id
              ? 15.6
              : Math.max(
                  15.2,
                  19.2 -
                    Math.log2(
                      Math.max(
                        1,
                        Number(
                          litFeature?.properties.renderHeightM ||
                            litFeature?.properties.heightM ||
                            selected.properties?.renderHeightM ||
                            selected.properties?.height ||
                            0,
                        ) / 25,
                        footprintSpan / 32,
                      ),
                    ),
                ),
          pitch: 55,
          bearing: map.getBearing(),
          viewBearing: litFeature
            ? clearBearingFor(litFeature, focusCenter, footprintSpan)
            : undefined,
          duration: reducedMotion.matches ? 0 : 1400,
          easing: (t) => t * t * (3 - 2 * t),
        });
    }
    kakaoBridge?.selectSpot(hasSpotSelection ? selected : null, {
      sparkle: play,
    });
  }
  let discIndex = null,
    discVersion = -1,
    lastViewBearing = null;
  /** Heading from which the selected building is least hidden by neighbours. */
  function clearBearingFor(feature, center, span) {
    if (!validCoordinates(center) || !buildingViews.size) return undefined;
    if (!discIndex || discVersion !== miniatureVersion) {
      discIndex = buildingDiscs(
        uniqueBuildingFeatures([...buildingViews.values()]),
        CENTER,
      );
      discVersion = miniatureVersion;
    }
    const height = Number(
      feature.properties.renderHeightM || feature.properties.heightM || 10,
    );
    lastViewBearing = clearViewBearing(
      discIndex,
      {
        center,
        targetId: feature.properties.id,
        targetHeight: feature.properties.mosqueLod4 ? MOSQUE_HEIGHT : height,
        radius: Math.max(6, span / 2),
        pitch: 55,
      },
      { current: map.getBearing(), previous: lastViewBearing },
    );
    return lastViewBearing;
  }
  function showDetail(p, { sparkle = true } = {}) {
    if (!p || p.visibility === "tersembunyi") return;
    if (p.type === "home") {
      showHomeDetail(p, { sparkle });
      return;
    }
    spotSelectionVersion++;
    const switching =
      hasSpotSelection && (selected.id !== p.id || selected.type !== p.type);
    const focus = sparkle;
    if (!hasSpotSelection)
      spotJourney.enter(activeMapMode, () =>
        activeMapMode === "kakao"
          ? kakaoBridge?.view() || null
          : {
              center: map.getCenter().toArray(),
              zoom: map.getZoom(),
              pitch: map.getPitch(),
              bearing: map.getBearing(),
            },
      );
    selected = p;
    hasSpotSelection = true;
    ensureSpotMarker(p);
    applyResidentHighlights();
    syncSpotSelection(sparkle, focus);
    const residentCard = p.type === "resident";
    // Figma Card/Resident: family name, members and street address stay hidden.
    $("#detail-name").textContent = residentCard
      ? t("Warga Al-Falah", "알팔라 주민", "Al-Falah resident")
      : placeDisplayName(p, lang);
    {
      const shown = $("#detail-name").textContent;
      const alt = lang === "ko" ? p.name : p.ko;
      $("#detail-ko").textContent =
        residentCard || !alt || alt === shown ? "" : alt;
    }
    $("#detail").dataset.kind = p.type;
    $("#detail-address").textContent = residentCard
      ? residentAreaLabel(p)
      : (p.address ||
        (p.visibility === "area"
          ? t("Lokasi perkiraan", "대략적인 위치", "Approximate location")
          : validCoordinates(p.coords)
            ? p.coords.map((x) => x.toFixed(5)).join(", ")
            : "—"));
    $(".mosque-art").style.display = p.type === "mosque" ? "flex" : "none";
    $("#interior-button").style.display = p.type === "mosque" ? "flex" : "none";
    $("#detail-category").textContent =
      p.type === "mosque"
        ? t(
            "JANTUNG KAMPUNG KITA",
            "우리 동네의 중심",
            "HEART OF OUR NEIGHBORHOOD",
          )
        : t("CERITA DARI KAMPUNG", "동네 이야기", "NEIGHBORHOOD STORIES");
    $("#detail-tag").textContent =
      p.type === "mosque"
        ? t("Masjid & komunitas", "모스크 & 커뮤니티", "Mosque & community")
        : p.type === "resident"
          ? t("Rumah warga", "주민 가구", "Resident home")
          : p.type === "facility"
            ? t("Fasilitas umum", "공공시설", "Public facility")
            : p.type === "park"
              ? t("Taman & alam", "공원 & 자연", "Park & nature")
              : buildingTag(p, lang);
    $("#detail").dataset.category = placeCategory(p);
    $("#detail-extra").replaceChildren();
    $("#detail-stats")?.replaceChildren();
    if ($("#detail-more")) $("#detail-more").open = p.type !== "resident";
    if (p.type === "mosque") {
      $("#detail-description").textContent = p.description[lang];
      $("#detail-note").textContent = t(
        "Denah GIS resmi · volume fasad menunggu tinggi resmi VWorld. Interior adalah demo terpisah dan tidak menjadi sumber tinggi peta.",
        "공식 GIS 외곽 · VWorld 높이 확보 전 입면 볼륨 보류. 내부 데모는 지도 높이 근거가 아닙니다.",
        "Official GIS footprint · facade volume awaits a documented VWorld height. The separate interior demo is not a map height source.",
      );
      const mosqueReference = assumedBuildings.find(
        (f) => f.properties.role === "mosque",
      );
      const mosqueView =
        mosqueReference &&
        buildingViews.get(mosqueReference.properties.id)?.properties;
      if (mosqueView?.renderHeightM > 0) {
        $("#detail-note").textContent = blenderMosque ? t(
          "Bentuk dan tinggi hingga struktur atap dari VWorld LoD4. Fasad mengacu pada foto CIS Seoul, Naver Street View dan Kakao Roadview. Ukuran pintu masuk kanan, sisi belakang dan interior merupakan interpretasi.",
          "건물과 옥상 구조물까지의 높이는 VWorld LoD4 기준입니다. 외관은 CIS Seoul 사진과 네이버 거리뷰, 카카오 로드뷰를 참고했습니다. 오른쪽 출입구 크기와 뒷면, 내부는 추정한 모습입니다.",
          "VWorld LoD4 geometry and height include rooftop structures. Exterior based on CIS Seoul photos, Naver Street View and Kakao Roadview. Right entrance dimensions, rear and interior are illustrative.",
        ) : t(
          "Denah GIS dipertahankan; tinggi model 3D dipisahkan dari tinggi register. Fasad mengikuti referensi pengguna; interior tetap demo terpisah.",
          "GIS 외곽을 유지하며 모델 높이와 대장 높이를 구분합니다. 입면은 사용자 참고 자료 기반이고 내부 데모는 별도입니다.",
          "GIS footprint retained; native model and registry heights remain distinct. Facade follows user references; the interior is a separate demo.",
        );
      }
    } else if (p.type === "resident") {
      renderResidentDetail(p);
    } else if (p.type === "facility" || p.type === "park") {
      $("#detail-description").textContent =
        p.description?.[lang] ||
        (facilityTips[p.amenity] || facilityTips.default)[lang];
      if (p.localizedName) {
        $("#detail-note").textContent = "";
      } else {
        $("#detail-extra").textContent =
          t(
            "TMI: nama lokal tercatat sebagai ",
            "현지 이름: ",
            "Local name: ",
          ) + p.ko;
        $("#detail-note").textContent = t(
          "Acuan: denah resmi / referensi peta pengguna · pintu masuk dan layanan perlu dikonfirmasi",
          "공식 외곽 / 사용자 지도 참고 · 출입구와 운영 정보 확인 필요",
          "Reference: official outline / user map reference · confirm entrances and services",
        );
      }
      if (activeMapMode === "three" && p.surveyId === SINGIL_ID)
        $("#detail-note").textContent = t(
          "VWorld LoD4 · Fasad KAF mengacu pada foto Pintu 2 dan plaza. Sisi lainnya mengikuti tekstur model.",
          "VWorld LoD4 · 2번 출구와 광장은 사진을, 나머지 면은 모델 텍스처를 참고한 KAF 입면입니다.",
          "VWorld LoD4 · KAF facades based on photos of Exit 2 and the plaza, with other sides interpreted from model textures.",
        );
      if (isKbriBuilding(p.surveyId))
        $("#detail-note").textContent = t(
          "VWorld LoD4 · tinggi model 23,96 m · fasad bergaya KAF berdasarkan foto KBRI.",
          "VWorld LoD4 · 모델 높이 23.96m · 대사관 사진을 참고한 KAF 입면.",
          "VWorld LoD4 · model height 23.96 m · KAF facade based on embassy photography.",
        );
      if (p.id === YEOUIDO_SPOT.id)
        $("#detail-note").textContent = t(
          "Acuan posisi: Kakao Map/Skyview · bentuk fasilitas dan pohon adalah interpretasi visual, bukan survei.",
          "위치 참고: 카카오맵·스카이뷰 · 시설 형태와 수목은 시각적 해석이며 실측 자료가 아닙니다.",
          "Position reference: Kakao Map/Skyview · facilities and trees are visual interpretations, not surveyed geometry.",
        );
      if (p.id === ASSEMBLY_SPOT.id) {
        $("#detail-note").textContent = t(
          "Bentuk lengkap termasuk kubah berasal dari mesh LoD4 VWorld; material pilar, kaca dan kubah bergaya KAF mengacu pada foto KTO/Seoul. Citra satelit VWorld dipakai untuk orientasi. Tinggi mesh 66,52 m dipisahkan dari tinggi registrasi blok 28 m. Titik spot adalah jangkar gedung, bukan pintu masuk terverifikasi; Kakao Skyview belum dapat dibuka.",
          "돔 포함 VWorld LoD4 원본 형상. 기둥·유리·돔은 KTO/서울 사진 참고 KAF 재질이며 위성영상으로 방향을 확인했습니다. 메시 수직 범위 66.52m와 대장 높이 28m는 별개입니다. 표식은 건물 기준점이며 출입구 실측이 아닙니다. 카카오 스카이뷰 미검증.",
          "Complete VWorld LoD4 geometry including the dome, with KAF materials informed by KTO/Seoul photos and orientation checked against VWorld satellite imagery. The 66.52 m mesh extent is distinct from the 28 m registry block height. Marker is a building anchor, not a verified entrance; Kakao Skyview unavailable.",
        );
      }
      if (p.ko === "영등포공원")
        $("#detail-note").textContent +=
          " · " +
          t(
            "Posisi fasilitas GIS diselaraskan dari foto peta pengguna dengan acuan sudut GIS; bukan koordinat survei. Vegetasi tetap ilustratif.",
            "GIS 기준 모서리에 사용자 지도 사진을 정합한 시설 배치입니다. 현장 실측 좌표는 아니며 수목은 시각화입니다.",
            "GIS facility positions align the user's map image to GIS corner controls; not field-survey coordinates. Vegetation is illustrative.",
          );
    } else {
      $("#detail-description").textContent = t(
        "Belum ada data warga KAF untuk bangunan ini. Bangunan di peta tidak berarti rumah anggota KAF.",
        "이 건물에 등록된 KAF 주민 정보가 없습니다. 지도 건물이 KAF 주민 주택을 의미하지는 않습니다.",
        "No KAF resident record for this building. A building on this map does not imply KAF residency.",
      );
      $("#detail-extra").textContent =
        p.properties.height > 0
          ? t("Tinggi: ", "높이: ", "Height: ") +
            p.properties.height +
            " m · " +
            (p.properties.heightEstimated
              ? t("estimasi tampilan", "표시용 추정", "display estimate")
              : p.properties.heightKind === "vworld-3d-model"
                ? t("model 3D VWorld", "VWorld 3D 모델", "VWorld 3D model")
                : p.properties.registerSource &&
                    p.properties.registerHeightStatus === "positive"
                  ? "건축HUB / VWorld"
                  : "VWorld")
          : t(
              "Tinggi belum tersedia · denah datar tanpa volume",
              "높이 미기재 · 평면 외곽만 표시",
              "Height unavailable · flat footprint only",
            );
      if (p.properties.mainUseName)
        $("#detail-extra").textContent += ` · ${p.properties.mainUseName}`;
      if (p.properties.official && !p.properties.height)
        $("#detail-extra").textContent = t(
          "Tinggi tidak tersedia · hanya denah resmi",
          "높이 미기재 · 공식 외곽선만 표시",
          "Height missing · official outline only",
        );
      const info = p.properties;
      const nativeStation =
        activeMapMode === "three" && isStationBuilding(p.surveyId || p.id);
      const nativeMall = activeMapMode === "three" && (p.surveyId || p.id) === TIMES_SQUARE_ID;
      const nativeSingil = activeMapMode === "three" && (p.surveyId || p.id) === SINGIL_ID;
      if (nativeStation || nativeMall || nativeSingil) {
        const modelHeight = nativeSingil ? SINGIL_HEIGHT
          : nativeMall ? TIMES_SQUARE_HEIGHT : YEONGDEUNGPO_STATION.modelHeightM;
        $("#detail-extra").textContent =
          `${t("Bentang vertikal model LoD4", "LoD4 모델 수직 범위", "LoD4 model vertical extent")}: ${modelHeight.toFixed(2)} m`;
        if (Number(info.heightM) > 0)
          $("#detail-extra").textContent +=
            ` · ${t("Tinggi registrasi blok", "등록 건물 높이", "Registered block height")}: ${info.heightM} m`;
      }
      const fields = [
        [info.floors, t("Lantai", "지상층", "Floors"), ""],
        [
          info.undergroundFloors,
          t("Lantai bawah tanah", "지하층", "Basement floors"),
          "",
        ],
        [
          info.buildingAreaM2,
          t("Luas bangunan", "건축면적", "Building area"),
          " m²",
        ],
        [
          info.grossFloorAreaM2,
          t("Total luas lantai", "연면적", "Gross floor area"),
          " m²",
        ],
        [
          info.siteAreaM2,
          t(
            "Luas lahan (data sumber)",
            "대지면적(원자료)",
            "Site area (source record)",
          ),
          " m²",
        ],
      ];
      for (const [raw, label, unit] of fields) {
        if (
          raw == null ||
          raw === "" ||
          !Number.isFinite(Number(raw)) ||
          Number(raw) <= 0
        )
          continue;
        $("#detail-extra").textContent +=
          ` · ${label}: ${Number(raw).toLocaleString(lang === "id" ? "id-ID" : lang === "ko" ? "ko-KR" : "en-US", { maximumFractionDigits: 2 })}${unit}`;
      }
      if (info.structureName)
        $("#detail-extra").textContent +=
          ` · ${t("Struktur", "구조", "Structure")}: ${info.structureName}`;
      $("#detail-note").textContent = info.official
        ? `국토교통부 · VWorld · CC BY${info.dataDate ? " · " + info.dataDate : ""}${info.apiId ? " · " + info.apiId : " · ID " + p.id}${info.apiFetchedAt ? " · " + t("API diambil", "API 조회", "API fetched") + " " + new Date(info.apiFetchedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }) : ""}`
        : "Feature ID " + p.id;
      const photoMatch = facadePhotoMatch(p.id);
      const nativeMatch = facadeNativeMatch(p.id);
      if (info.buildingPropertiesCheckedAt)
        $("#detail-note").textContent +=
          ` · getBuildingUse ${new Date(info.buildingPropertiesCheckedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })}`;
      if (info.registerCheckedAt)
        $("#detail-note").textContent +=
          ` · 건축HUB getBrTitleInfo ${new Date(info.registerCheckedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })}`;
      if (info.heightEstimated && !nativeStation)
        $("#detail-note").textContent +=
          " · " +
          t(
            "Tinggi estimasi untuk melengkapi tampilan 3D, bukan ukuran resmi",
            "3D 표시용 추정 높이이며 공식 치수가 아닙니다",
            "Estimated height for complete 3D display, not an official measurement",
          ) +
          ` (${info.heightEstimateBasis}).`;
      if (info.lanePart && !info.heightEstimated)
        $("#detail-note").textContent += " · " + t(
          "Tinggi model VWorld LoD4. Detail fasad mengikuti foto jalan.",
          "높이는 VWorld LoD4 기준이며 외관은 거리 사진을 참고했습니다.",
          "VWorld LoD4 model height. Facade details based on street imagery.",
        );
      else if (info.heightKind === "vworld-3d-model")
        $("#detail-note").textContent +=
          " · " +
          t(
            "Tinggi berasal dari model native VWorld, bukan isian tinggi register. Poligon GIS tetap dipertahankan.",
            "높이는 VWorld 원본 3D 모델 치수이며 대장 높이와 구분됩니다. GIS 외곽은 유지합니다.",
            "Height comes from the native VWorld model, distinct from registry height. GIS footprint retained.",
          );
      if (activeMapMode === "three" && photoMatch)
        $("#detail-note").textContent +=
          " · " +
          t(
            `Perbandingan citra per gedung · ${photoMatch.source.split(" ")[0]} ${photoMatch.reviewedAt}. ${photoMatch.summaryId}`,
            photoMatch.summaryKo
              ? `건물별 공개 사진 비교 ${photoMatch.reviewedAt}. ${photoMatch.summaryKo} 숨은 면과 세부는 미검증입니다.`
              : `건물별 VWorld 영상 비교 ${photoMatch.reviewedAt}. 보이는 면의 색상만 해석했으며 숨은 면과 창문 세부는 미검증입니다.`,
            `Building-specific image review ${photoMatch.reviewedAt}. ${photoMatch.limitations}`,
          );
      else if (activeMapMode === "three" && nativeMatch)
        $("#detail-note").textContent +=
          " · " +
          t(
            "Warna dinding/atap dicocokkan dari tekstur UV model VWorld pada poligon ini; disesuaikan untuk pencahayaan siang. Pola jendela dan sisi tersembunyi masih interpretasi. Roadview Kakao belum diverifikasi.",
            "이 외곽에 정합된 VWorld UV 텍스처 색상 참고·주간 표시 보정. 창문과 가려진 면은 해석이며 카카오 로드뷰 미검증입니다.",
            "Wall/roof colours sampled from the matched VWorld model UV texture and adapted for daylight. Window rhythm and hidden elevations remain interpretations; Kakao Roadview not verified.",
          );
      else if (
        activeMapMode === "three" &&
        info.facadeStyle &&
        p.id !== TIMES_SQUARE_ID &&
        p.id !== SINGIL_ID &&
        !isStationBuilding(p.id) &&
        !isStationEastBuilding(p.id) &&
        !isAssemblyBuilding(p.id)
      )
        $("#detail-note").textContent +=
          " · " +
          t(
            "Fasad interpretasi tipologi dari referensi VWorld; belum diverifikasi per gedung.",
            "VWorld 참고 유형별 입면 해석이며 개별 건물 사진과 대조되지 않았습니다.",
            "Facade typology interprets VWorld references; not verified against individual building photos.",
          );
      if (isAssemblyBuilding(p.id))
        $("#detail-note").textContent +=
          " · " +
          t(
            "Model utuh 국회의사당 dari LoD4 VWorld termasuk kubah; material KAF berdasarkan referensi KTO/Seoul dan citra satelit VWorld. Pola jendela adalah interpretasi. Registrasi blok 28 m tetap disimpan pada data sumber.",
            "국회의사당 돔 포함 VWorld LoD4 원본·KAF 재질. KTO/서울 사진과 위성영상 참고, 창문 해석. 원자료 대장 높이 28m 보존.",
            "Complete Assembly LoD4 mesh including dome, with KAF materials informed by KTO/Seoul photos and VWorld satellite imagery. Window pattern is interpreted; the 28 m registry block height is preserved in source data.",
          );
      if (isStationEastBuilding(p.id))
        $("#detail-note").textContent +=
          " · " +
          t(
            "Geometri dan tinggi berasal langsung dari mesh LoD4 VWorld. Fasad putih/abu-abu dengan aksen bata dan bingkai jendela bergaya KAF; pola jendela adalah interpretasi dari UV dan foto eksterior. Kakao Skyview belum dapat diverifikasi.",
            "VWorld LoD4 원본 형상·높이. 흰색·회색과 벽돌색 입면은 KAF 스타일 해석이며 창문은 UV·외관 사진 참고입니다. 카카오 스카이뷰 미검증.",
            "Direct native VWorld LoD4 geometry and height. White/grey facades, brick accents and frames use the KAF style; window layout interprets UV and exterior photos. Kakao Skyview not verified.",
          );
      if (isStationBuilding(p.surveyId || p.id))
        $("#detail-note").textContent +=
          " · " +
          t(
            "Kompleks stasiun memakai bentuk asli VWorld LoD4 dengan material fasad bergaya diorama KAF: batu terang, kaca biru abu-abu, bingkai dan papan nama. Jendela serta penempatan papan nama adalah interpretasi, bukan survei fasad. Foto pada artikel September 2026 menjadi pembanding; tanggal pemotretannya belum terverifikasi. Model dirender satu kali tanpa skala vertikal. Bentang vertikal model 65,18 m berbeda dari tinggi registrasi blok 60,1 m; keduanya tidak disamakan. Tidak ada rel atau peron buatan di atap.",
            "VWorld LoD4 원본 형상에 KAF 디오라마 석재·유리·창틀·간판 재질을 적용했습니다. 창문과 간판 위치는 해석입니다. 2026년 9월 기사 사진은 참고이며 촬영일은 미확인입니다. 모델 좌표와 수직 축척을 유지합니다. 모델 수직 범위 65.18m는 등록 높이 60.1m와 별개입니다. 인공 지붕 선로·승강장은 추가하지 않습니다.",
            "Native VWorld LoD4 geometry with KAF diorama stone, glazing, frames and signage. Windows and sign placement are interpretations. Photos published in September 2026 are references; capture dates unverified. Rendered once at source coordinates without vertical scaling. The 65.18 m model extent is distinct from the 60.1 m registered block height. No procedural rooftop tracks or platforms.",
          );
      // Not a KAF spot: a friendly guess instead of registry figures.
      $("#detail-description").textContent = buildingQuip(p, lang);
      $("#detail-extra").textContent = "";
    }
    const genericBuilding = !["mosque", "resident", "home", "facility", "park"].includes(p.type);
    // Public facilities/registry buildings only; never search residents' identities.
    if (!["home", "resident"].includes(p.type)) {
      const query = p.address || p.properties?.address || p.ko || p.name;
      if (query) {
        const links = document.createElement("div");
        links.style.cssText =
          "display:flex;gap:16px;flex-wrap:wrap;margin-top:16px";
        for (const reference of mapReferenceLinks(query)) {
          const a = document.createElement("a");
          a.href = reference.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = reference.provider + " ↗";
          links.append(a);
        }
        $("#detail-extra").append(links);
      }
      if (p.properties?.official && !genericBuilding) {
        const review = locationReview(p.properties.id || p.id);
        const status = document.createElement("p");
        status.style.cssText = "font-size:12px;line-height:1.5;margin-top:12px";
        status.textContent = review
          ? t(
              "Naver: ada catatan pencarian identitas/alamat · sudut poligon belum diverifikasi.",
              "네이버: 명칭·주소 검색 기록 있음 · 외곽 모서리 미검증.",
              "Naver: identity/address search recorded · polygon corners not verified.",
            )
          : t(
              "Pencocokan visual Naver/Kakao: belum diperiksa untuk gedung ini.",
              "네이버·카카오 시각 대조: 이 건물은 아직 미확인.",
              "Naver/Kakao visual match: this building has not been reviewed.",
            );
        $("#detail-extra").append(status);
      }
    }
    detailMotion.open({ switching });
  }
  function closeSpot({ restore = true } = {}) {
    if (!hasSpotSelection) return;
    spotSelectionVersion++;
    spotCamera.cancel();
    const previous = spotJourney.exit(activeMapMode);
    const focusTarget = root.querySelector(
      '.poi[data-selected="true"], .kakao-poi[data-selected="true"]',
    );
    const focusWasInside = $("#detail").contains(document.activeElement);
    detailMotion.close();
    hasSpotSelection = false;
    outsideResidentMarker?.remove();
    outsideResidentMarker = null;
    if (transientSpot) {
      transientSpot.marker.remove();
      markers = markers.filter(
        (entry) => entry.marker !== transientSpot.marker,
      );
      placeRegistry.delete(transientSpot.place.id);
      kakaoBridge?.removePlace(transientSpot.place.id);
      transientSpot = null;
    }
    applyResidentHighlights();
    if (restore && previous)
      moveCamera({
        ...previous,
        duration: reducedMotion.matches ? 0 : 1100,
        easing: (t) => t * t * (3 - 2 * t),
      });
    if (focusWasInside)
      (focusTarget?.isConnected ? focusTarget : $("#search")).focus({
        preventScroll: true,
      });
  }
  $("#close-detail").onclick = () => closeSpot();
  root.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        !root.querySelector("dialog[open]") &&
        hasSpotSelection
      ) {
        event.preventDefault();
        closeSpot();
      }
    },
    { signal: eventCleanup.signal },
  );
  const areaViews = {
    yeouido: coverage.yeouidoView,
    all: coverage.allView,
    singil: SINGIL_VIEW,
    yeong: { center: [126.9065, 37.5138], zoom: 15.7, pitch: 55, bearing: 10 },
  };
  root.querySelectorAll("[data-area]").forEach(
    (b) =>
      (b.onclick = () => {
        root
          .querySelectorAll("[data-area]")
          .forEach((x) => x.classList.toggle("active", x === b));
        closeSpot({ restore: false });
        const view = { ...areaViews[b.dataset.area], duration: 1400 };
        moveCamera(view);
      }),
  );
  $("#home").onclick = () => showDetail(mosque);
  // Bridge for the React shell (Figma pages): areas, mosque focus, overview preview.
  root.addEventListener(
    "kaf:area",
    (event) =>
      root.querySelector(`[data-area="${event.detail}"]`)?.click(),
    { signal: eventCleanup.signal },
  );
  root.addEventListener("kaf:focus-mosque", () => showDetail(mosque), {
    signal: eventCleanup.signal,
  });
  root.addEventListener(
    "kaf:preview",
    () => {
      closeSpot({ restore: false });
      if (activeMapMode !== "three") setMapMode("three");
      moveCamera({ ...areaViews.singil, center: mosque.coords, zoom: 16.2, duration: 0 });
    },
    { signal: eventCleanup.signal },
  );
  $("#detail-route") &&
    ($("#detail-route").onclick = () => {
      if (!validCoordinates(selected?.coords)) return;
      spotCamera.cancel();
      const [a, b] = [mosque.coords, selected.coords];
      map.fitBounds(
        [
          [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
          [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
        ],
        { padding: { top: 140, bottom: 140, left: 380, right: 460 }, maxZoom: 17.5, pitch: 50 },
      );
    });
  $("#detail-contact") &&
    ($("#detail-contact").onclick = () =>
      root.dispatchEvent(new CustomEvent("kaf:contact")));
  let buttonZoomTarget = null;
  function smoothZoom(delta) {
    spotCamera.cancel();
    if (activeMapMode === "kakao") return kakaoBridge?.zoom(delta);
    const current = map.getZoom();
    buttonZoomTarget = Math.max(
      map.getMinZoom(),
      Math.min(
        map.getMaxZoom(),
        Math.max(
          current - 2,
          Math.min(current + 2, (buttonZoomTarget ?? current) + delta * 0.75),
        ),
      ),
    );
    map.easeTo({
      zoom: buttonZoomTarget,
      duration: reducedMotion.matches ? 0 : 650,
      easing: (t) => 1 - Math.pow(1 - t, 3),
    });
  }
  map.on("moveend", () => {
    buttonZoomTarget = null;
  });
  map.on("movestart", () => {
    $("#hover-label").style.display = "none";
    map.getCanvas().style.cursor = "";
    if (officialHovered) map.setFeatureState(officialHovered, { hover: false });
    officialHovered = null;
  });
  $("#zoom-in").onclick = () => smoothZoom(1);
  $("#zoom-out").onclick = () => smoothZoom(-1);
  $("#north").onclick = () => {
    spotCamera.cancel();
    map.easeTo({ bearing: 0 });
  };
  $("#tilt").onclick = () =>
    setMapMode(activeMapMode === "kakao" ? "three" : "kakao");
  root.querySelectorAll("[data-layer]").forEach(
    (input) =>
      (input.onchange = () => {
        const key = input.dataset.layer;
        visibility[key] = input.checked;
        kakaoBridge?.setVisibility(key, input.checked);
        markers
          .filter((m) => markerLayer(m) === key)
          .forEach((m) =>
            setLabelVisible(m.marker.getElement(), input.checked),
          );
        if (key === "apartment") applyApartmentFilter();
        for (const id of [
          "official-volumes",
          "official-outlines",
          "unmeasured-footprints",
        ])
          if (key === "warga" && map.getLayer(id))
            map.setLayoutProperty(
              id,
              "visibility",
              input.checked ? "visible" : "none",
            );
        if (key === "park" && map.getLayer("parks"))
          map.setLayoutProperty(
            "parks",
            "visibility",
            input.checked ? "visible" : "none",
          );
        if (key === "warga" && map.getLayer("resident-footprints"))
          map.setLayoutProperty(
            "resident-footprints",
            "visibility",
            input.checked ? "visible" : "none",
          );
        if (key === "warga")
          for (const id of [
            "connections-glow",
            "connections-halo",
            "connections",
          ])
            if (map.getLayer(id))
              map.setLayoutProperty(
                id,
                "visibility",
                input.checked ? "visible" : "none",
              );
      }),
  );
  let volumeFilter;
  function applyApartmentFilter() {
    if (!map.getLayer("official-volumes")) return;
    if (volumeFilter === undefined)
      volumeFilter = map.getFilter("official-volumes") ?? null;
    const hideApartments = ["!=", ["get", "category"], "apartment"];
    map.setFilter(
      "official-volumes",
      visibility.apartment
        ? volumeFilter
        : volumeFilter
          ? ["all", volumeFilter, hideApartments]
          : hideApartments,
    );
  }
  /** Lets the React shell show live counts (Figma stats pill, legend, overview). */
  function emitStats() {
    const stats = residentStats(residents);
    const counts = { mosque: 0, warga: 0, apartment: 0, school: 0, facility: 0, park: 0 };
    for (const entry of markers) counts[markerLayer(entry)]++;
    counts.warga = stats.families;
    counts.apartment = new Set(
      [...buildingViews.values()]
        .filter((view) => view?.properties?.category === "apartment")
        .map((view) => view.properties.id),
    ).size;
    // Per-area family counts from the dong in each address (counts only, no records).
    const areas = { all: stats.families, singil: 0, yeong: 0, yeouido: 0 };
    for (const p of residents.filter((r) => r.visibility !== "tersembunyi")) {
      const key = residentKawasan(p);
      if (key) areas[key]++;
    }
    root.dispatchEvent(
      new CustomEvent("kaf:stats", {
        detail: {
          areas,
          families: stats.families,
          members:
            publicMembers ??
            (residents.some((p) => Number.isInteger(p.members))
              ? stats.members
              : null),
          located: stats.located,
          counts,
        },
      }),
    );
  }
  function markerLabel(p) {
    return p.coordinateSource?.precision === "site"
      ? placeDisplayName(p, lang) +
          " · " +
          t(
            "rujukan alamat, blok A belum pasti",
            "주소 대표점 · A동 미확인",
            "address reference · A block unverified",
          )
      : placeDisplayName(p, lang);
  }
  function updateLanguage() {
    document.documentElement.lang = lang;
    for (const { marker, place } of markers) {
      const element = marker.getElement();
      element.title = placeHoverLabel(place, lang);
      const label = markerLabel(place);
      element.querySelector(".place-name").textContent = label;
      element.setAttribute("aria-label", label);
    }
    kakaoBridge?.setLanguage(lang);
    root.querySelectorAll("[data-i]").forEach((el) => {
      if (words[lang][el.dataset.i]) el.innerHTML = words[lang][el.dataset.i];
    });
    updateSurveyUI();
    const legendLabels = {
      mosque: "Masjid Al-Falah",
      home: t("Rumah / warga", "주거 / 주민", "Homes / residents"),
      apartment: t("Apartemen", "아파트", "Apartments"),
      school: t("Sekolah", "학교", "Schools"),
      civic: t("Fasilitas umum", "생활·공공시설", "Facilities"),
    };
    root.querySelectorAll("[data-legend]").forEach((el) => {
      el.textContent = legendLabels[el.dataset.legend];
    });
    if ($("#detail").style.display === "block")
      showDetail(selected, { sparkle: false });
    updateResidentSummary();
    updateSurveyUI();
    updateClock();
    renderWeather();
    if (interiorScene) setInteriorFloor(interiorFloor);
  }
  // addEventListener, not .onclick: React assigns its own onclick to buttons.
  root.addEventListener(
    "click",
    (event) => {
      const b = event.target.closest?.("[data-lang]");
      if (!b || !root.contains(b) || b.dataset.lang === lang) return;
      lang = b.dataset.lang;
      updateLanguage();
    },
    { signal: eventCleanup.signal },
  );
  $("#search").onkeydown = (e) => {
    if (e.key !== "Enter") return;
    const q = e.target.value.trim().toLowerCase();
    if (!q) return;
    let p = [mosque, ...facilities, ...residents].find(
      (p) =>
        residentSearchText(p).includes(q) ||
        placeDisplayName(p, lang).toLowerCase().includes(q) ||
        p.en?.toLowerCase().includes(q),
    );
    if (!p) {
      const feature = [...buildingViews.values()].find(({ properties: info }) =>
        [
          info.id,
          info.name,
          info.block,
          info.address,
          info.id === YEONGDEUNGPO_STATION.id
            ? "Stasiun Yeongdeungpo 영등포역 Yeongdeungpo Station"
            : "",
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
      if (feature) {
        const info = feature.properties;
        const ring =
          feature.geometry.type === "Polygon"
            ? feature.geometry.coordinates[0]
            : feature.geometry.coordinates[0][0];
        const points = ring.slice(0, -1);
        const coords = points.reduce(
          (sum, point) => [
            sum[0] + point[0] / points.length,
            sum[1] + point[1] / points.length,
          ],
          [0, 0],
        );
        p = {
          id: info.id,
          type: "building",
          coords,
          name:
            [info.name, info.block].filter(Boolean).join(" ") || info.address,
          address: info.address,
          properties: {
            ...info,
            official: true,
            height: info.renderHeightM,
            heightSource:
              info.renderHeightM > 0 ? "official-gis" : "unavailable",
          },
        };
      }
    }
    if (p) {
      focusResidentOrPlace(p);
    } else
      toast(
        t(
          "Tempat belum ditemukan. Coba nama Korea.",
          "장소를 찾지 못했습니다. 한국어 이름으로 검색해 보세요.",
          "Place not found. Try the Korean name.",
        ),
      );
  };
  function updateClock() {
    const now = new Date();
    $("#lighting-label").textContent = t(
      "Cahaya diorama",
      "디오라마 조명",
      "Diorama lighting",
    );
    const lightingLabels = [
      t("Otomatis · Seoul", "자동 · 서울", "Auto · Seoul"),
      t("Pratinjau siang", "낮 미리보기", "Day preview"),
      t("Pratinjau senja", "해질녘 미리보기", "Dusk preview"),
      t("Pratinjau malam", "밤 미리보기", "Night preview"),
    ];
    [...$("#lighting-preview").options].forEach((option, index) => {
      option.textContent = lightingLabels[index];
    });
    $("#clock").textContent = now.toLocaleTimeString("en-GB", {
      timeZone: "Asia/Seoul",
      hour: "2-digit",
      minute: "2-digit",
    });
    const m = Number(
      new Intl.DateTimeFormat("en", {
        timeZone: "Asia/Seoul",
        month: "numeric",
      }).format(now),
    );
    const season = m < 3 || m === 12 ? 0 : m < 6 ? 1 : m < 9 ? 2 : 3;
    $("#season").textContent =
      [
        ["Musim dingin", "Musim semi", "Musim panas", "Musim gugur"],
        ["겨울", "봄", "여름", "가을"],
        ["Winter", "Spring", "Summer", "Autumn"],
      ][["id", "ko", "en"].indexOf(lang)][season];
    $("#year").textContent = now.getFullYear();
    document.body.dataset.season = season;
    refreshEnvironment();
  }
  function applyEnvironment(state) {
    lightingState = state;
    blenderMosque?.userData.setDaylight(state.daylight);
    laneModel?.userData.setDaylight(state.daylight);
    singilBlocks?.setDaylight(state.daylight);
    if (map.getLayer("base"))
      map.setPaintProperty("base", "raster-brightness-max", state.raster);
    if (mosqueLayer.ambient) {
      mosqueLayer.ambient.intensity = state.ambient;
      mosqueLayer.ambient.color
        .set("#c1d2f5")
        .lerp(new THREE.Color("#f5f9ff"), state.daylight);
      mosqueLayer.ambient.groundColor
        .set("#697b9f")
        .lerp(new THREE.Color("#b6bca8"), state.daylight);
      mosqueLayer.sun.intensity = state.sun;
      mosqueLayer.sun.color
        .set("#a7bfff")
        .lerp(new THREE.Color("#fff1d6"), state.daylight)
        .lerp(new THREE.Color("#ffac65"), state.warmth);
      mosqueLayer.renderer.toneMappingExposure = state.exposure;
    }
    diorama?.setEnvironment(state);
    root.dataset.lightingPhase = state.phase;
    document.body.dataset.rain = state.rain > 0 ? "true" : "false";
    map.triggerRepaint();
  }
  function refreshEnvironment() {
    const target = environmentAt({
      weather,
      daily: solarDaily,
      mode: lightingMode,
    });
    $("#lighting-preview").title = target.solarSource
      ? t(
          "Cahaya otomatis mengikuti matahari terbit/terbenam Seoul · Open-Meteo",
          "서울 일출·일몰 시간에 따른 자동 조명 · Open-Meteo",
          "Automatic lighting follows Seoul sunrise/sunset · Open-Meteo",
        )
      : t(
          "Jadwal perkiraan 06:00–18:00 KST sampai data matahari tersedia",
          "일출·일몰 정보 연결 전: 06:00–18:00 KST 임시 일정",
          "Estimated 06:00–18:00 KST schedule until solar data is available",
        );
    cancelAnimationFrame(lightingFrame);
    const from = { ...lightingState },
      start = performance.now();
    const animate = (time) => {
      if (destroyed) return;
      const fraction = reducedMotion.matches
        ? 1
        : Math.min(1, (time - start) / 1200);
      const ease = fraction * fraction * (3 - 2 * fraction);
      const state = { ...target };
      for (const k of Object.keys(target))
        if (typeof target[k] === "number")
          state[k] = from[k] + (target[k] - from[k]) * ease;
      applyEnvironment(state);
      if (fraction < 1) lightingFrame = requestAnimationFrame(animate);
    };
    lightingFrame = requestAnimationFrame(animate);
  }
  $("#lighting-preview").addEventListener(
    "change",
    (event) => {
      lightingMode = event.target.value;
      refreshEnvironment();
    },
    { signal: eventCleanup.signal },
  );
  updateClock();
  const clockInterval = setInterval(updateClock, 30000);
  async function loadWeather() {
    try {
      const r = await fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=37.5131264&longitude=126.9147442&current=temperature_2m,is_day,precipitation,weather_code,cloud_cover&daily=sunrise,sunset&forecast_days=2&timezone=Asia%2FSeoul",
        { signal: requests.signal },
      );
      if (!r.ok) throw Error();
      const forecast = await r.json();
      weather = forecast.current;
      solarDaily = forecast.daily;
      if (destroyed) return;
      renderWeather();
    } catch {
      if (destroyed) return;
      $("#weather-description").textContent = t(
        "Cuaca tidak tersedia",
        "날씨 연결 안 됨",
        "Weather unavailable",
      );
      $("#temperature").textContent = "— °C";
    }
  }
  function renderWeather() {
    if (!weather) return;
    $("#temperature").textContent = Math.round(weather.temperature_2m) + "°C";
    $("#weather-icon").innerHTML = remixIcon(
      weather.precipitation > 0 ? "rain" : weather.is_day ? "sun" : "moon",
    );
    $("#weather-description").textContent =
      (weather.precipitation > 0
        ? t("Hujan", "비", "Rain")
        : weather.cloud_cover > 50
          ? t("Berawan", "흐림", "Cloudy")
          : t("Cerah", "맑음", "Clear"));
    $("#weather-badge")?.setAttribute(
      "data-tone",
      weather.precipitation > 0 ? "rain" : weather.is_day ? "day" : "night",
    );
    refreshEnvironment();
  }
  loadWeather();
  const weatherInterval = setInterval(loadWeather, 900000);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "visible") {
        updateClock();
        loadWeather();
      }
    },
    { signal: eventCleanup.signal },
  );
  function openInfo(html) {
    $("#info-content").innerHTML = html;
    $("#info-dialog").showModal();
  }
  root
    .querySelectorAll(".dialog-close")
    .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
  root.querySelectorAll("dialog").forEach((d) =>
    d.addEventListener(
      "click",
      (e) => {
        if (e.target === d) d.close();
      },
      { signal: eventCleanup.signal },
    ),
  );
  $("#sources").onclick = () =>
    openInfo(
      t(
        "<h2>Sumber & akurasi data</h2><p>Peta 3D tidak memakai bangunan, jalan, POI, taman atau tile OSM. Peta dasar: VWorld WMTS. Denah bangunan: 국토교통부 / VWorld GIS건물통합정보 (CC BY); tinggi resmi positif dari VWorld dan pemeriksaan register 건축HUB. Pencocokan 건축HUB memakai GIS ID → nomor register dan persil yang sama. Jika tinggi register kosong, tinggi model native 3D VWorld yang cocok secara poligon dipakai dan ditandai terpisah. Jika kedua sumber kosong, volume dilengkapi dengan estimasi jumlah lantai × 3,1–3,5 m, atau tinggi tipologi jika lantai juga kosong. Estimasi ditandai jelas dan tidak mengubah tinggi resmi. Bangunan di bawah 30 m² ditunda tampilnya sampai ditinjau; rumah warga dan model khusus dikecualikan dari penyaringan ukuran. Ini kebijakan tampilan, bukan bukti bangunan tersebut tidak ada.</p><p>Kakao Map/Skyview menjadi acuan pencocokan visual. Semua denah belum diperiksa satu per satu terhadap Kakao; poligon dan tinggi bukan hasil ekstraksi Kakao. Fasad memakai warna tekstur UV VWorld bila model cocok dengan poligon; jendela dan sisi tersembunyi tetap interpretasi. Fasad tanpa pasangan masih ilustrasi tipologi. Roadview Kakao belum diperiksa per gedung. Lokasi fasilitas memakai jangkar denah resmi, bukan pintu masuk terverifikasi. POI lama yang belum dipindahkan tidak ditampilkan.</p><p>Cakupan mengikuti batas administrasi resmi Yeongdeungpo-gu (VWorld LT_C_ADSIGG_INFO, 11560). Bangunan mempertahankan poligon asli dengan titik interior di dalam distrik. Sillim hanya menampilkan pin warga dan rute hijau, tanpa lingkungan 3D. Jalan VWorld LT_L_SPRD dipisah antara jalan tampilan di dalam distrik dan jaringan routing yang dapat melewati luar distrik. Lebar dan tiang lampu adalah ilustrasi. Rute hijau mengikuti jaringan lokal ini; akses jalan kaki dan perbedaan elevasi belum diverifikasi. Taman: Yeouido mengikuti Kakao/Skyview; Yeongdeungpo mengikuti foto peta pengguna yang disejajarkan dengan GIS. Batas dan pohon adalah interpretasi, bukan survei. Taman lama lainnya ditunda.</p><p>Cahaya mengikuti waktu Seoul dan Open-Meteo; jika jadwal matahari belum tersedia, dipakai perkiraan 06:00–18:00 KST. Eksterior dan interior masjid mengikuti referensi pengguna, volume eksterior masjid memakai tinggi yang tersedia menurut kebijakan sumber di atas; interior tetap demo terpisah.</p>",
        "<h2>출처 및 정확도</h2><p>3D 지도는 OSM 건물·도로·POI·공원·타일을 사용하지 않습니다. 배경과 건물 외곽은 국토교통부 VWorld입니다. VWorld 및 건축HUB의 공식 높이를 우선 사용합니다. 건축HUB는 GIS ID·대장 PK·동일 필지로 대조하며 대장 높이가 없으면 도형 대조된 VWorld 원본 3D 모델 높이를 별도 출처로 사용합니다. 두 높이가 모두 없으면 층수 × 3.1–3.5m 또는 유형별 기본 높이로 3D를 완성합니다. 추정값은 표시하며 공식 높이를 덮어쓰지 않습니다. 30m² 미만 건물은 검토 전까지 숨깁니다. 주민 주택과 별도 모델은 예외입니다. 이는 건물 부재 판정이 아닙니다.</p><p>카카오맵·스카이뷰는 대조 기준이며 모든 외곽을 개별 검증하지 않았습니다. 도형·높이는 카카오 추출 자료가 아닙니다. 시설 표식은 공식 건물 중심이며 출입구가 아닙니다. 이전 미검토 시설·공원은 표시하지 않습니다.</p><p>도로: VWorld LT_L_SPRD, 2026-10-24. 폭과 가로등은 예시이며 보행 접근성·입체교차는 미검증입니다. 여의도공원은 카카오 참고, 영등포공원은 사용자 지도 사진 정합 기반입니다. 조명은 서울 시각과 Open-Meteo를 따릅니다. 마스지드 외관도 위 높이 출처 정책을 따르며 내부 데모는 별도입니다.</p>",
        "<h2>Sources & accuracy</h2><p>The 3D map uses no OSM buildings, roads, POIs, parks or tiles. Basemap: VWorld WMTS. Buildings: Ministry of Land / VWorld registry outlines (CC BY), with positive official heights from VWorld and 건축HUB register checks. 건축HUB matching uses the GIS ID to register PK bridge and the same parcel. When registry height is missing, a geometrically matched native VWorld 3D model height is used with separate provenance. When both are missing, display estimates use recorded floors × 3.1–3.5 m, or illustrative category defaults when floors are absent. Estimates are labeled and never overwrite official heights. Structures below 30 m² are deferred, except resident homes and dedicated models. Hiding a feature is not evidence that it does not exist.</p><p>Kakao Map/Skyview is the visual comparison reference; individual footprints have not all been verified. Polygons and heights are not extracted from Kakao. Matched facades use sampled VWorld UV texture colours; windows and hidden elevations remain interpretations. Unmatched buildings retain typology facades. Kakao Roadview has not been verified building by building. Facility anchors use registry building centres, not verified entrances. Unmigrated legacy POIs and parks are deferred.</p><p>Extent: official Yeongdeungpo-gu boundary (VWorld LT_C_ADSIGG_INFO, 11560). Buildings use their original polygons with an interior anchor in this district. Sillim has only a resident pin and a road-following green route, without a 3D environment. Roads: VWorld LT_L_SPRD; display roads are clipped to the district while the routing network may extend outside. Widths, poles and local routes are illustrative; pedestrian access and grade separation are unverified. Yeouido Park follows Kakao references; Yeongdeungpo Park interprets the user's map image aligned to GIS. Lighting follows Seoul time and Open-Meteo, with a 06:00–18:00 KST fallback. The mosque exterior follows the height source policy above; its interior remains a separate illustrative demo.</p>",
      ) +
        '<p><a href="https://www.vworld.kr/" target="_blank" rel="noreferrer">VWorld · 국토교통부 · CC BY</a><br><a href="https://www.data.go.kr/data/15134735/openapi.do" target="_blank" rel="noreferrer">국토교통부 건축HUB · building register</a><br><a href="https://map.kakao.com/" target="_blank" rel="noreferrer">Kakao Map · visual comparison reference</a><br><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo · CC BY 4.0</a></p>',
    );
  // Published build: anonymous area pins plus aggregate totals only
  // (scripts/export-public-residents.mjs). Never names, addresses or members.
  let publicMembers = null;
  async function initializeResidents() {
    if (!import.meta.env.DEV) {
      try {
        const r = await fetch(
          `${import.meta.env.BASE_URL}data/residents-public.json`,
          { signal: requests.signal },
        );
        if (r.ok) {
          const source = await r.json();
          localResidentSeed = normalizeResidents(source);
          publicMembers = Number.isInteger(source.summary?.members)
            ? source.summary.members
            : null;
        }
      } catch {}
      return;
    }
    if (import.meta.env.DEV) {
      try {
        const r = await fetch("/__local/kaf-residents", {
          cache: "no-store",
          signal: requests.signal,
        });
        if (r.ok) {
          const source = await r.json();
          localResidentSeed = normalizeResidents(source);
          localResidentDetails = source.localDetails === true;
        }
      } catch {
        if (destroyed) return;
        toast(
          t(
            "Data lokal tidak dapat dibaca",
            "로컬 주민 데이터를 읽지 못했습니다",
            "Could not read local resident data",
          ),
        );
      }
    }
  }
  function usesLocalResidentDetails() {
    return (
      import.meta.env.DEV && localResidentDetails && !importedResidentSession
    );
  }
  /** Exact homes (with consent) and anonymous pins snapped to an example house. */
  function showsHomeBuilding(place) {
    return canShowExactResident(place) || Boolean(place?.exampleBuilding);
  }
  /** Anonymous area pins: move each onto a nearby small house and highlight it.
   * The house is an illustrative stand-in, not the family's real home. */
  function snapAreaHomes(homes) {
    const taken = new Set(
      homes.filter(canShowExactResident).map((h) => h.surveyId).filter(Boolean),
    );
    const candidates = [];
    for (const [id, view] of buildingViews) {
      const props = view.properties || {};
      const h = props.renderHeightM;
      if (!(h > 0) || h > 20 || props.customModel) continue;
      const rings =
        view.geometry?.type === "Polygon"
          ? view.geometry.coordinates
          : view.geometry?.type === "MultiPolygon"
            ? view.geometry.coordinates[0]
            : null;
      if (!rings?.[0]?.length) continue;
      const ring = rings[0];
      let x = 0,
        y = 0,
        area = 0;
      const kx = 111320 * Math.cos((ring[0][1] * Math.PI) / 180);
      for (let i = 0; i < ring.length - 1; i++) {
        x += ring[i][0];
        y += ring[i][1];
        area +=
          (ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]) *
          kx *
          111320;
      }
      area = Math.abs(area) / 2;
      if (area < 40 || area > 700) continue;
      const centre = [x / (ring.length - 1), y / (ring.length - 1)];
      if (!containsBuilding(view.geometry, centre)) continue;
      candidates.push({ id, centre, kx });
    }
    for (const home of homes) {
      if (home.visibility !== "area" || !validCoordinates(home.coords)) continue;
      let best = null,
        bestD = 150;
      for (const c of candidates) {
        if (taken.has(c.id)) continue;
        const d = Math.hypot(
          (c.centre[0] - home.coords[0]) * c.kx,
          (c.centre[1] - home.coords[1]) * 111320,
        );
        if (d < bestD) (bestD = d), (best = c);
      }
      if (!best) continue;
      taken.add(best.id);
      for (const target of [home, ...(home.families || [])])
        Object.assign(target, {
          coords: best.centre,
          surveyId: best.id,
          exampleBuilding: true,
        });
    }
    return homes;
  }
  function canShowExactResident(place) {
    return (
      hasResidentConsent(place) ||
      (usesLocalResidentDetails() && place?.visibility === "tepat")
    );
  }
  function readResidents() {
    let records = importedResidentSession || localResidentSeed || [];
    try {
      const stored = localStorage.getItem("kaf-residents");
      // A saved project file is authoritative in development, including edits
      // to addresses/coordinates. Browser-only imports remain the fallback.
      if (
        stored &&
        localResidentSeed === null &&
        importedResidentSession === null
      )
        records = normalizeResidents(JSON.parse(stored));
    } catch {
      toast(
        t(
          "Data tersimpan tidak valid",
          "저장된 주민 데이터 형식을 확인하세요",
          "Invalid saved resident data",
        ),
      );
    }
    let locations = {};
    try {
      locations = JSON.parse(
        localStorage.getItem("kaf-resident-locations-v1") || "{}",
      );
    } catch {}
    // Browser-only imports/old placements are private input, never a consent bypass.
    // Reapply the projection after merging, including the lat/lng aliases.
    const withPlacements = records.map((p) => {
      const location =
        locations && typeof locations === "object"
          ? locations[p.buildingId] ||
            locations[`area-${p.id}`] ||
            locations[`resident-${p.id}`]
          : null;
      return validCoordinates(location?.coords)
        ? {
            ...p,
            coords: location.coords,
            lng: location.coords[0],
            lat: location.coords[1],
            coordinateSource: "manual",
          }
        : p;
    });
    if (usesLocalResidentDetails()) {
      return withPlacements.map((p) => ({ ...p, visibility: "tepat" }));
    }
    return publicResidents(withPlacements);
  }
  function inStudyArea(coords) {
    return validCoordinates(coords) && inDistrict(coords);
  }
  function residentStatus(p) {
    if (p.visibility === "area" && validCoordinates(p.coords))
      return t(
        "Lokasi area · bukan titik rumah",
        "지역 위치 · 실제 집 위치 아님",
        "Area location · not the home location",
      );
    if (p.coordinateSource === "manual" && p.coords)
      return t(
        "Posisi ditentukan pengguna · cek alamat asli",
        "사용자 지정 위치 · 원문 주소 확인",
        "User-placed location · check original address",
      );
    if (p.coordinateSource?.precision === "site")
      return t(
        "Titik lahan · posisi blok A belum terverifikasi",
        "B동 기준 주소 대표점 · A동 정밀 위치 미확인",
        "Site reference point · A block position unverified",
      );
    if (p.issue === "address-conflict")
      return t(
        "Periksa alamat / di luar kampung",
        "주소 확인 · 동네 밖",
        "Check address / outside neighborhood",
      );
    if (p.issue === "address-needed")
      return t(
        "Alamat rinci diperlukan",
        "상세 주소 필요",
        "Detailed address needed",
      );
    if (!validCoordinates(p.coords))
      return t("Menunggu koordinat", "좌표 확인 대기", "Awaiting coordinates");
    if (!inStudyArea(p.coords))
      return t(
        "Di luar Yeongdeungpo-gu · rute saja",
        "영등포구 밖 · 경로만",
        "Outside Yeongdeungpo-gu · route only",
      );
    return p.coordinateSource === "manual"
      ? t(
          "Posisi ditentukan pengguna",
          "사용자 지정 위치",
          "User-placed location",
        )
      : t(
          "Koordinat bangunan · perlu cek lapangan",
          "건물 좌표 · 현장 확인 필요",
          "Building location · verify on site",
        );
  }
  function updateResidentSummary() {
    const stats = residentStats(residents);
    const population = publicMembers ??
      (residents.some((p) => Number.isInteger(p.members))
        ? stats.members
        : "—");
    const summary = t(
      `${stats.families} keluarga · ${population} warga · ${stats.located} titik rujukan`,
      `${stats.families}가구 · ${population}명 · 참조좌표 ${stats.located}가구`,
      `${stats.families} families · ${population} residents · ${stats.located} reference points`,
    );
    $("#resident-count").textContent = summary;
    $('.community-card [data-i="waiting"]').textContent = residents.length
      ? summary
      : words[lang].waiting;
    $("#data-button").textContent = t(
      "Lihat data warga ↗",
      "주민 데이터 보기 ↗",
      "View residents ↗",
    );
    $("#residents-button").textContent = t(
      `Warga KAF · ${stats.families}`,
      `KAF 주민 · ${stats.families}가구`,
      `KAF residents · ${stats.families}`,
    );
    emitStats();
  }
  /** Green resident routes on the map, the 3D diorama and Kakao. */
  function updateRouteLines() {
    const lines = featureCollection(
      residentHomes.flatMap((home) => {
        const coordinates = smoothPath(residentRoute(home, roadRouter));
        return coordinates?.length > 1
          ? [
              {
                type: "Feature",
                properties: {
                  homeKey: home.buildingId,
                  outsideDistrict: !inDistrict(home.coords),
                  source: "VWorld LT_L_SPRD network",
                },
                geometry: { type: "LineString", coordinates },
              },
            ]
          : [];
      }),
    );
    if (map.getSource("connections"))
      map.getSource("connections").setData(lines);
    else {
      map.addSource("connections", { type: "geojson", data: lines });
      // Multiple solid strokes create a glow without cutting across buildings.
      for (const [id, width, blur, opacity, color] of [
        ["connections-glow", 16, 9, 0.3, "#1e9e55"],
        ["connections-halo", 8, 3, 0.65, "#3faf5a"],
        ["connections", 2.5, 0, 1, "#e3f8e6"],
      ])
        map.addLayer(
          {
            id,
            type: "line",
            source: "connections",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": color,
              "line-width": width,
              "line-blur": blur,
              "line-opacity": opacity,
            },
          },
          "mosque-three",
        );
    }
    for (const id of ["connections-glow", "connections-halo", "connections"])
      map.setLayoutProperty(
        id,
        "visibility",
        visibility.warga ? "visible" : "none",
      );
    markers
      .filter((m) => m.type === "resident")
      .forEach((m) => setLabelVisible(m.marker.getElement(), visibility.warga));
    miniatureRoutes = lines.features.map((f) => f.geometry.coordinates);
    diorama?.setRoutes(miniatureRoutes);
    kakaoBridge?.setRoutes(miniatureRoutes);
  }
  function loadResidents() {
    kakaoBridge?.removeHomes();
    for (const [id, p] of placeRegistry)
      if (["home", "resident"].includes(p.type)) placeRegistry.delete(id);
    markers
      .filter((m) => m.type === "resident")
      .forEach((m) => m.marker.remove());
    markers = markers.filter((m) => m.type !== "resident");
    // Residents outside Yeongdeungpo-gu are not shown for now (no 3D there).
    residents = readResidents().filter(
      (r) => !validCoordinates(r.coords) || inDistrict(r.coords),
    );
    residentHomes = snapAreaHomes(
      groupHomes(residents).filter(
        (h) => !h.issue || h.coordinateSource === "manual",
      ),
    );
    residentHomes.forEach(marker);
    updateRouteLines();
    renderHomeHighlights();
    updateSurveyModels();
    updateResidentSummary();
    declutterMarkers();
  }
  function updateResidentModels() {
    if (!residentModelGroup) return;
    for (const mesh of [...residentModelGroup.children]) {
      residentModelGroup.remove(mesh);
      mesh.traverse((o) => {
        o.geometry?.dispose();
        if (o.material)
          Array.isArray(o.material)
            ? o.material.forEach((m) => m.dispose())
            : o.material.dispose();
      });
    }
    for (const home of residentHomes) {
      if (!showsHomeBuilding(home) || !inStudyArea(home.coords)) continue;
      if (!showDemoModels) {
        const view = buildingViews.get(homeSurveyId(home));
        if (
          view &&
          view.properties.renderHeightM > 0 &&
          !view.properties.customModel
        ) {
          const record = {
            ...view.properties,
            geometry: view.geometry,
            heightM: view.properties.renderHeightM,
            heightSource: {
              kind: view.properties.heightKind,
              reference: "Display height; see building detail",
            },
          };
          residentModelGroup.add(
            prepareHomeHighlight(createSurveyMesh(record, CENTER)),
          );
        }
        continue;
      }
      const c = maplibregl.MercatorCoordinate.fromLngLat(home.coords);
      const g = new THREE.Group();
      g.position.set(
        (c.x - coordinate.x) / unit,
        0,
        (c.y - coordinate.y) / unit,
      );
      box(g, 8, 7, 10, 0, 3.5, 0, "#7eb49e");
      box(g, 8.5, 0.6, 10.5, 0, 7.3, 0, "#145d51");
      for (let f = 0; f < 2; f++)
        for (let w = 0; w < 3; w++)
          box(g, 1.3, 1.5, 0.15, -2.5 + w * 2.5, 2 + f * 3, 5.1, "#d5e9cf");
      box(g, 1.5, 2.5, 0.18, 0, 1.25, 5.2, "#235c50");
      residentModelGroup.add(g);
    }
  }
  function renderHomeHighlights() {
    homeFootprints = residentHomes.flatMap((home) => {
      const id = homeSurveyId(home);
      const geometry =
        officialFootprints.get(id) ||
        buildingSurveys.find((r) => r.id === id)?.geometry;
      return geometry
        ? [
            {
              type: "Feature",
              id: home.id,
              properties: { homeKey: home.buildingId, homeId: home.id },
              geometry,
            },
          ]
        : [];
    });
    const data = featureCollection(homeFootprints);
    if (map.getSource("resident-footprints"))
      map.getSource("resident-footprints").setData(data);
    else {
      map.addSource("resident-footprints", { type: "geojson", data });
      map.addLayer({
        id: "resident-footprints",
        type: "line",
        source: "resident-footprints",
        paint: { "line-color": "#08c85f", "line-width": 3, "line-opacity": 1 },
      });
      map.on("click", "resident-footprints", (event) => {
        if (placingResident || pickSceneModel(event)) return;
        const home = residentHomes.find(
          (p) => p.id === event.features[0].properties.homeId,
        );
        if (home) showHomeDetail(home);
      });
    }
    map.setLayoutProperty(
      "resident-footprints",
      "visibility",
      visibility.warga ? "visible" : "none",
    );
    kakaoBridge?.setHomeFootprints(homeFootprints);
    applyResidentHighlights();
  }
  function homeSurveyId(p) {
    if (!showsHomeBuilding(p) || !inStudyArea(p.coords)) return null;
    return (
      p.surveyId ||
      buildingSurveys.find((r) => r.buildingId === p.buildingId)?.id ||
      null
    );
  }
  function prepareHomeHighlight(mesh, outlineOnly = true) {
    mesh.userData.outlineOnly = outlineOnly;
    mesh.material.transparent = true;
    mesh.material.opacity = outlineOnly ? 0 : 1;
    mesh.material.depthTest = false;
    mesh.material.depthWrite = false;
    mesh.renderOrder = 20;
    mesh.frustumCulled = false;
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({
        color: "#08d568",
        depthTest: false,
        depthWrite: false,
        transparent: true,
        opacity: 0.95,
      }),
    );
    edges.renderOrder = 21;
    edges.frustumCulled = false;
    mesh.add(edges);
    return mesh;
  }
  function applyResidentHighlights() {
    const next = new Set(residentHomes.map(homeSurveyId).filter(Boolean));
    const selectedId =
      hasSpotSelection && selected.type === "resident"
        ? homeSurveyId(selected)
        : null;
    const homeKey =
      hasSpotSelection && selected.type === "resident"
        ? selected.buildingId
        : null;
    const colors = miniatureReady ? residentColor : PLACEHOLDER_VOLUME;
    if (map.getLayer("official-volumes"))
      map.setPaintProperty("official-volumes", "fill-extrusion-color", colors);
    if (map.getLayer("official-outlines"))
      map.setPaintProperty("official-outlines", "fill-extrusion-color", colors);
    if (map.getLayer("resident-footprints")) {
      const chosen = ["==", ["get", "homeKey"], homeKey || ""];
      map.setPaintProperty("resident-footprints", "line-color", [
        "case",
        chosen,
        "#ffbf00",
        "#08c85f",
      ]);
      map.setPaintProperty("resident-footprints", "line-width", [
        "case",
        chosen,
        4,
        2.5,
      ]);
    }
    for (const source of ["official-volumes", "official-outlines"])
      if (map.getSource(source)) {
        for (const id of residentBuildingIds)
          if (!next.has(id))
            map.setFeatureState(
              { source, id },
              { resident: false, selected: false },
            );
        for (const id of next)
          map.setFeatureState(
            { source, id },
            { resident: true, selected: id === selectedId },
          );
      }
    residentBuildingIds = next;
    syncSpotSelection();
    for (const mesh of [
      ...(residentModelGroup?.children || []),
      ...(assumedResidentGroup?.children || []),
    ]) {
      if (!mesh.material?.color) continue;
      const chosen = mesh.userData.buildingSurvey === selectedId;
      mesh.material.color.set(buildingColor(mesh.userData.buildingSurvey));
      mesh.material.emissive.set(chosen ? "#b37c13" : "#087c37");
      mesh.material.emissiveIntensity = 0;
      mesh.material.opacity = mesh.userData.outlineOnly ? 0 : 1;
      for (const edge of mesh.children)
        if (edge.material?.color)
          edge.material.color.set(chosen ? "#ffbf00" : "#08d568");
    }
  }
  function addDetailRow(label, value) {
    const row = document.createElement("div");
    row.className = "resident-detail-row";
    const title = document.createElement("span");
    title.textContent = label;
    const text = document.createElement("strong");
    text.textContent = value || t("Belum diisi", "미기재", "Not provided");
    row.append(title, text);
    $("#detail-extra").append(row);
  }
  /** Dong-level place for a resident card, never the street address. */
  function residentAreaLabel(p) {
    const address = p.address || "";
    const dong = /신길\s?(\d)동/.exec(address)?.[1];
    const area = dong
      ? t(`Singil ${dong}-dong`, `신길${dong}동`, `Singil ${dong}-dong`)
      : p.kawasan === "singil" || /신길/.test(address)
        ? t("Singil-dong", "신길동", "Singil-dong")
      : p.kawasan === "yeong"
        ? t("Yeongdeungpobon-dong", "영등포본동", "Yeongdeungpobon-dong")
      : /여의도/.test(address)
        ? t("Yeouido-dong", "여의동", "Yeouido-dong")
        : /영등포(본)?동/.test(address)
          ? t("Yeongdeungpobon-dong", "영등포본동", "Yeongdeungpobon-dong")
          : null;
    const gu = /영등포구/.test(address) || area
      ? t("Yeongdeungpo-gu", "영등포구", "Yeongdeungpo-gu")
      : t("Seoul", "서울", "Seoul");
    return area ? `${area} · ${gu}` : gu;
  }
  /** Figma Card/Resident quick stats: straight-line distance, not a routed walk. */
  function renderResidentQuickStats(p) {
    const box = $("#detail-stats");
    if (!box || !validCoordinates(p.coords)) return;
    const rad = Math.PI / 180;
    const [lng1, lat1] = mosque.coords;
    const [lng2, lat2] = p.coords;
    const a =
      Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
      Math.cos(lat1 * rad) *
        Math.cos(lat2 * rad) *
        Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
    const metres = 6371000 * 2 * Math.asin(Math.sqrt(a));
    // Street detour ≈ 1.3 × straight line, walking ≈ 80 m/min.
    const minutes = Math.max(1, Math.round((metres * 1.3) / 80));
    const dong = /신길\s?(\d)동/.exec(p.address || "")?.[1];
    const area = dong
      ? t(`Singil ${dong}`, `신길${dong}동`, `Singil ${dong}`)
      : p.kawasan === "singil" || /신길/.test(p.address || "")
        ? t("Singil", "신길동", "Singil")
      : p.kawasan === "yeong"
        ? t("Yeongdeungpobon", "영등포본동", "Yeongdeungpobon")
      : /여의도/.test(p.address || "")
        ? t("Yeouido", "여의도", "Yeouido")
        : /영등포본?동/.test(p.address || "")
          ? t("Yeongdeungpobon", "영등포본동", "Yeongdeungpobon")
          : t("Yeongdeungpo", "영등포구", "Yeongdeungpo");
    const stats = [
      ["route", `≈${minutes} ${t("mnt", "분", "min")}`, t("jalan kaki ke masjid", "모스크까지 도보", "walk to mosque")],
      [
        "pin",
        metres < 1000
          ? `${Math.round(metres / 10) * 10} m`
          : `${(metres / 1000).toFixed(1)} km`,
        t("dari masjid", "모스크에서", "from mosque"),
      ],
      ["map", area, t("kawasan", "지역", "area")],
    ];
    for (const [icon, value, label] of stats) {
      const stat = document.createElement("div");
      stat.className = "kaf-stat";
      const img = document.createElement("img");
      img.src = `/assets/figma/card-${icon}.svg`;
      img.alt = "";
      const b = document.createElement("b");
      b.textContent = value;
      const span = document.createElement("span");
      span.textContent = label;
      stat.append(img, b, span);
      box.append(stat);
    }
    box.title = t(
      "Jarak garis lurus; waktu jalan kaki adalah perkiraan.",
      "직선거리 기준이며 도보 시간은 추정치입니다.",
      "Straight-line distance; walking time is an estimate.",
    );
  }
  function renderResidentDetail(p) {
    renderResidentQuickStats(p);
    $("#detail-description").textContent =
      p.notes ||
      t(
        "Alasan pindah belum diisi.",
        "이주 사유 미기재",
        "Move reason not provided.",
      );
    // Members and move-in date are behind the card's privacy rows (Figma).
    addDetailRow(
      t("Status lokasi", "위치 상태", "Location status"),
      residentStatus(p),
    );
    if (p.coordinateSource?.url) {
      try {
        const url = new URL(p.coordinateSource.url);
        if (url.protocol === "https:") {
          const link = document.createElement("a");
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noreferrer";
          link.textContent = t(
            "Sumber koordinat bangunan ↗",
            "건물 좌표 출처 ↗",
            "Building coordinate source ↗",
          );
          $("#detail-extra").append(link);
        }
      } catch {}
    }
    const currentView = buildingViews.get(p.surveyId)?.properties;
    const currentHeight = currentView?.renderHeightM;
    addDetailRow(
      t("Model rumah", "주택 모델", "House model"),
      !validCoordinates(p.coords)
        ? t("Menunggu koordinat", "좌표 확인 대기", "Awaiting coordinates")
        : p.visibility === "area"
          ? t(
              "Bangunan contoh di area ini · bukan rumah sebenarnya.",
              "이 지역의 예시 건물 · 실제 집 아님",
              "Example building in this area · not the real home.",
            )
          : !inStudyArea(p.coords)
            ? t(
                "Di luar Yeongdeungpo-gu · hanya pin dan rute hijau, tanpa model bangunan.",
                "영등포구 밖 · 주택 표식과 초록 경로만 표시합니다.",
                "Outside Yeongdeungpo-gu · pin and green route only, no building model.",
              )
            : currentHeight > 0
              ? currentView.heightEstimated
                ? t(
                    "Volume memakai estimasi tampilan, bukan tinggi resmi.",
                    "표시용 추정 높이 사용.",
                    "Volume uses a display estimate, not an official height.",
                  )
                : currentView.heightKind === "vworld-3d-model"
                  ? t(
                      "Volume memakai tinggi model native VWorld.",
                      "VWorld 원본 3D 모델 높이 사용.",
                      "Volume uses the native VWorld model height.",
                    )
                  : t(
                      "Volume memakai tinggi resmi VWorld.",
                      "VWorld 공식 높이 사용.",
                      "Volume uses an official VWorld height.",
                    )
              : t(
                  "Tinggi resmi belum tersedia · denah datar, tanpa perkiraan.",
                  "공식 높이 미기재 · 추정 없이 평면 표시.",
                  "Official height unavailable · flat footprint, no estimate.",
                ),
    );
    if (p.roadAddress)
      addDetailRow(
        t("Alamat jalan", "도로명 주소", "Road address"),
        p.roadAddress,
      );
    if (p.coordinateSource?.precision === "site")
      addDetailRow(
        t("Blok bangunan", "건물 동 구분", "Building block"),
        t(
          "Alamat A dikonfirmasi pengguna. Sumber publik memilih B; koordinat ini hanya rujukan lahan.",
          "A동 주소는 사용자 확인. 공개 페이지는 B동을 선택하므로 현재 좌표는 B동 기준 주소 대표점입니다.",
          "A block confirmed by user. The public page selects B, so this coordinate is only a site reference.",
        ),
      );
    if (currentHeight > 0)
      addDetailRow(
        currentView.heightEstimated
          ? t("Tinggi estimasi", "추정 높이", "Estimated height")
          : currentView.heightKind === "vworld-3d-model"
            ? t(
                "Tinggi model VWorld",
                "VWorld 모델 높이",
                "VWorld model height",
              )
            : t("Tinggi GIS resmi", "공식 GIS 높이", "Official GIS height"),
        `${currentHeight} m · ${currentView.heightEstimated ? currentView.heightEstimateBasis : "VWorld"}`,
      );
    else if (p.buildingMeasurements?.reportedHeightM)
      addDetailRow(
        t(
          "Tinggi pada salinan register",
          "대장 재게시 높이",
          "Republished register height",
        ),
        p.buildingMeasurements.reportedHeightM +
          " m · " +
          t(
            "belum dipasangkan dengan denah luar",
            "외곽 도형과 미결합",
            "not yet paired to an outline",
          ),
      );
    if (p.issue === "address-conflict") {
      addDetailRow(
        t("Catatan alamat", "주소 검토", "Address review"),
        t(
          "Alamat asli mencantumkan Yeongdeungpo + Sillim. Kandidat publik: Gwanak-gu. Belum dikoreksi.",
          "원문에 영등포구와 신림동이 함께 표기되어 있습니다. 공개 주소의 관악구 후보와 대조가 필요합니다. 원문은 유지했습니다.",
          "Original says Yeongdeungpo + Sillim. Public address suggests Gwanak-gu. Original preserved.",
        ),
      );
    }
    const nearbyFamilies = p.buildingId
      ? residents.filter((r) => r.buildingId === p.buildingId)
      : [];
    if (nearbyFamilies.length > 1) {
      const group = document.createElement("div");
      group.className = "family-choices";
      const label = document.createElement("span");
      label.textContent =
        p.visibility === "area"
          ? t(
              `${nearbyFamilies.length} keluarga di area ini`,
              `이 지역의 ${nearbyFamilies.length}가구`,
              `${nearbyFamilies.length} households in this area`,
            )
          : t(
              "Satu bangunan",
              "같은 건물의 가구",
              "Households in this building",
            );
      group.append(label);
      for (const family of nearbyFamilies) {
        const btn = document.createElement("button");
        btn.textContent = placeDisplayName(family, lang);
        btn.classList.toggle("selected", family.id === p.id);
        btn.setAttribute("aria-pressed", String(family.id === p.id));
        btn.onclick = () => showDetail(family, { sparkle: false });
        group.append(btn);
      }
      $("#detail-extra").append(group);
    }
    const place = document.createElement("button");
    place.className = "secondary resident-place";
    place.textContent = validCoordinates(p.coords)
      ? t("Ubah posisi di peta", "지도 위치 수정", "Adjust map location")
      : t("Tentukan posisi di peta", "지도에서 위치 지정", "Place on map");
    place.onclick = () => startPlacing(p);
    $("#detail-extra").append(place);
    $("#detail-note").textContent = t(
      "Sumber warga: Notion dari pengguna · lokal",
      "주민 정보: 사용자가 제공한 Notion · 로컬",
      "Residents: user-supplied Notion · local",
    );
  }
  function showHomeDetail(home, options) {
    const current =
      selected?.type === "resident" &&
      home.families.find((f) => f.id === selected.id);
    showDetail(current || home.families[0], options);
  }
  function focusResidentOrPlace(p) {
    outsideResidentMarker?.remove();
    outsideResidentMarker = null;
    showDetail(p);
    if (p.coords && validCoordinates(p.coords)) {
      if (!inStudyArea(p.coords)) {
        if (!markers.some((entry) => sameSpot(entry.place, p))) {
          const element = document.createElement("button");
          element.className = "poi resident-marker outside-marker";
          element.textContent =
            placeDisplayName(p, lang) +
            " · " +
            t("luar area", "구역 밖", "outside area");
          element.onclick = () => showDetail(p);
          outsideResidentMarker = new maplibregl.Marker({ element })
            .setLngLat(p.coords)
            .addTo(map);
        }
        toast(
          t(
            "Di luar Yeongdeungpo-gu; hanya pin dan rute jalan ditampilkan.",
            "영등포구 밖은 주택 표식과 초록 경로만 표시합니다.",
            "Outside Yeongdeungpo-gu; only the resident pin and green road route are shown.",
          ),
        );
      }
    } else toast(residentStatus(p));
  }
  function renderResidentPanel() {
    const root = document.createElement("div");
    root.className = "resident-panel";
    const h = document.createElement("h2");
    h.textContent = t(
      "Warga Kampung Al-Falah",
      "Kampung Al-Falah 주민",
      "Kampung Al-Falah residents",
    );
    const stats = residentStats(residents);
    const population = publicMembers ??
      (residents.some((p) => Number.isInteger(p.members))
        ? stats.members
        : "—");
    const summary = document.createElement("p");
    summary.className = "resident-stats";
    summary.textContent = t(
      `${stats.families} keluarga · ${population} warga · ${stats.located} koordinat`,
      `${stats.families}가구 · ${population}명 · 좌표 ${stats.located}가구`,
      `${stats.families} families · ${population} residents · ${stats.located} reference points`,
    );
    const note = document.createElement("p");
    note.textContent = t(
      "Data dari Notion. Lokasi tanpa koordinat tidak ditandai secara acak. Waktu dan alasan pindah ditampilkan sesuai isian asli.",
      "Notion 원본 데이터입니다. 좌표가 없는 집은 임의로 배치하지 않습니다. 이주 시기와 사유는 원문을 유지했습니다.",
      "User-supplied Notion data. Unlocated homes are never placed at guessed positions. Move dates and reasons retain the original wording.",
    );
    const search = document.createElement("input");
    search.type = "search";
    search.placeholder = t(
      "Cari keluarga atau alamat…",
      "가구명·주소 검색…",
      "Search families or addresses…",
    );
    search.setAttribute("aria-label", "Search residents");
    const list = document.createElement("div");
    list.className = "resident-list";
    function renderList() {
      const query = search.value.toLowerCase();
      list.replaceChildren();
      for (const p of residents.filter(
        (p) =>
          residentSearchText(p).includes(query) ||
          placeDisplayName(p, lang).toLowerCase().includes(query),
      )) {
        const button = document.createElement("button");
        button.className = "resident-row";
        const title = document.createElement("b");
        title.textContent = placeDisplayName(p, lang);
        const count = document.createElement("span");
        count.className = "member-count";
        count.textContent = Number.isInteger(p.members)
          ? `${p.members} ${t("orang", "명", "people")}`
          : t("Belum diisi", "미기재", "Not provided");
        const address = document.createElement("small");
        address.textContent = p.address || "—";
        const badge = document.createElement("em");
        badge.className = !p.coords || p.issue ? "pending" : "located";
        badge.textContent = residentStatus(p);
        button.append(title, count, address, badge);
        button.onclick = () => {
          $("#info-dialog").close();
          focusResidentOrPlace(p);
        };
        list.append(button);
      }
      if (!list.children.length) {
        const empty = document.createElement("p");
        empty.textContent = t(
          "Tidak ada keluarga yang cocok.",
          "일치하는 가구가 없습니다.",
          "No matching families.",
        );
        list.append(empty);
      }
    }
    search.oninput = renderList;
    renderList();
    root.append(h, summary, note, search, list);
    const tools = document.createElement("div");
    tools.className = "resident-tools";
    const importLabel = document.createElement("label");
    importLabel.textContent = t(
      "Impor JSON Notion",
      "Notion JSON 가져오기",
      "Import Notion JSON",
    );
    const input = document.createElement("input");
    input.id = "import-data";
    input.type = "file";
    input.accept = "application/json";
    const status = document.createElement("p");
    status.id = "import-status";
    input.onchange = async (e) => {
      if (!e.target.files?.[0]) return;
      try {
        const records = normalizeResidents(
          JSON.parse(await e.target.files[0].text()),
        );
        localStorage.setItem("kaf-residents", JSON.stringify(records));
        importedResidentSession = records;
        loadResidents();
        renderResidentPanel();
      } catch (err) {
        status.textContent = err.message;
      }
    };
    importLabel.append(input);
    const reset = document.createElement("button");
    reset.textContent = t(
      "Gunakan data lokal awal",
      "초기 로컬 데이터로 복원",
      "Restore local seed",
    );
    reset.onclick = () => {
      importedResidentSession = null;
      localStorage.removeItem("kaf-residents");
      localStorage.removeItem("kaf-resident-locations-v1");
      loadResidents();
      renderResidentPanel();
    };
    tools.append(importLabel, reset, status);
    root.append(tools);
    $("#info-content").replaceChildren(root);
    if (!$("#info-dialog").open) $("#info-dialog").showModal();
  }
  $("#data-button").onclick = renderResidentPanel;
  $("#residents-button").onclick = renderResidentPanel;
  function stopPlacing() {
    placingResident = null;
    placementPreview?.remove();
    placementPreview = null;
    $("#placement-banner").hidden = true;
    map.getCanvas().style.cursor = "";
  }
  function startPlacing(p) {
    setMapMode("three");
    stopPlacing();
    placingResident = p;
    $("#placement-banner").hidden = false;
    $("#placement-instruction").textContent =
      t(
        "Klik posisi bangunan untuk ",
        "건물 위치를 클릭하세요: ",
        "Click the building location for ",
      ) + p.name;
    $("#placement-confirm").hidden = true;
    $("#detail").style.display = "none";
    map.getCanvas().style.cursor = "crosshair";
  }
  $("#placement-cancel").onclick = stopPlacing;
  map.on("click", (e) => {
    if (!placingResident) return;
    const coords = [e.lngLat.lng, e.lngLat.lat];
    if (!inStudyArea(coords)) {
      toast(
        t(
          "Posisi di luar area kampung",
          "동네 범위를 벗어난 위치입니다",
          "Position is outside the study area",
        ),
      );
      return;
    }
    placementPreview?.remove();
    placementPreview = new maplibregl.Marker({ color: "#d5aa30" })
      .setLngLat(coords)
      .addTo(map);
    $("#placement-instruction").textContent =
      placingResident.name + " · " + coords.map((v) => v.toFixed(6)).join(", ");
    $("#placement-confirm").hidden = false;
    $("#placement-confirm").onclick = () => {
      const p = placingResident;
      let saved = {};
      try {
        saved = JSON.parse(
          localStorage.getItem("kaf-resident-locations-v1") || "{}",
        );
      } catch {}
      saved[p.buildingId] = { coords, coordinateSource: "manual" };
      localStorage.setItem("kaf-resident-locations-v1", JSON.stringify(saved));
      stopPlacing();
      loadResidents();
      showDetail(residents.find((r) => r.id === p.id));
      toast(
        t(
          "Posisi disimpan hanya di browser ini",
          "이 브라우저에 위치를 저장했습니다",
          "Location saved in this browser",
        ),
      );
    };
  });
  let interiorRenderer,
    interiorScene,
    interiorCamera,
    interiorControls,
    interiorFrame,
    interiorObserver,
    interiorModel,
    interiorFloor = 1;
  function openInterior() {
    $("#interior-dialog").showModal();
    $("#interior-dialog")
      .querySelectorAll("[data-i]")
      .forEach((el) => {
        if (words[lang][el.dataset.i])
          el.textContent = words[lang][el.dataset.i];
      });
    if (!interiorRenderer) {
      const container = $("#interior-canvas");
      interiorScene = new THREE.Scene();
      interiorScene.background = new THREE.Color("#e5ebdf");
      interiorCamera = new THREE.PerspectiveCamera(
        42,
        container.clientWidth / container.clientHeight,
        0.1,
        300,
      );
      interiorCamera.position.set(10.5, 11, 12);
      interiorRenderer = new THREE.WebGLRenderer({ antialias: true });
      interiorRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      container.appendChild(interiorRenderer.domElement);
      interiorControls = new OrbitControls(
        interiorCamera,
        interiorRenderer.domElement,
      );
      interiorControls.target.set(0, 0.65, 0);
      interiorControls.enableDamping = true;
      interiorControls.minDistance = 4;
      interiorControls.maxDistance = 45;
      interiorControls.maxPolarAngle = Math.PI / 2.05;
      interiorScene.add(new THREE.HemisphereLight(0xffffff, 0x6c7d55, 3));
      const light = new THREE.DirectionalLight(0xffefd4, 3);
      light.position.set(10, 30, 20);
      interiorScene.add(light);
      setInteriorFloor(interiorFloor);
      interiorObserver = new ResizeObserver(() => {
        interiorRenderer.setSize(container.clientWidth, container.clientHeight);
        interiorCamera.aspect = container.clientWidth / container.clientHeight;
        interiorCamera.updateProjectionMatrix();
      });
      interiorObserver.observe(container);
    }
    const animate = () => {
      interiorFrame = requestAnimationFrame(animate);
      interiorControls.update();
      interiorRenderer.render(interiorScene, interiorCamera);
    };
    animate();
  }
  function setInteriorFloor(level) {
    interiorFloor = level;
    if (interiorScene) {
      if (interiorModel) {
        interiorScene.remove(interiorModel);
        disposeBuilding(interiorModel);
      }
      interiorModel = createMosqueFloor(level);
      interiorScene.add(interiorModel);
    }
    root
      .querySelectorAll("[data-mosque-floor]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(Number(button.dataset.mosqueFloor) === level),
        ),
      );
    const plan = MOSQUE_PLAN.floors[level - 1];
    $("#mosque-floor-size").textContent =
      `${plan.length.toFixed(2)} × ${plan.depth.toFixed(2)} m`;
    $("#mosque-floor-note").textContent =
      level === 1
        ? t(
            "Ruang salat · lemari 3,87 × 1,16 m · tangga kanan. Ukuran dari gambar; detail furnitur diperkirakan.",
            "예배실 · 수납실 3.87 × 1.16m · 우측 계단. 도면 치수 기반, 가구 세부는 근사치입니다.",
            "Prayer hall · wardrobe 3.87 × 1.16 m · stairs at right. Plan dimensions; furniture details approximate.",
          )
        : t(
            "Kantor & kamar kiri · ruang komunitas tengah · dapur, toilet dan balkon kanan. Detail furnitur diperkirakan.",
            "좌측 사무실·침실 · 중앙 커뮤니티 공간 · 우측 주방·화장실·발코니. 가구 세부는 근사치입니다.",
            "Office & bedroom at left · community space at center · kitchen, toilet and balcony at right. Furniture approximate.",
          );
  }
  root.querySelectorAll("[data-mosque-floor]").forEach((button) => {
    button.onclick = () => setInteriorFloor(Number(button.dataset.mosqueFloor));
  });
  $("#mosque-top-view").onclick = () => {
    interiorControls.target.set(0, 0, 0);
    const aspect = interiorCamera.aspect;
    const fov = THREE.MathUtils.degToRad(interiorCamera.fov);
    const plan = MOSQUE_PLAN.floors[interiorFloor - 1];
    const distance =
      (Math.max(plan.depth, plan.length / aspect) / (2 * Math.tan(fov / 2))) *
        1.28 +
      3;
    interiorCamera.position.set(0, distance, 0.01);
    interiorControls.update();
  };
  $("#mosque-orbit-view").onclick = () => {
    interiorControls.target.set(0, 0.65, 0);
    interiorCamera.position.set(10.5, 11, 12);
    interiorControls.update();
  };
  $("#interior-button").onclick = openInterior;
  $("#interior-dialog").addEventListener(
    "close",
    () => cancelAnimationFrame(interiorFrame),
    { signal: eventCleanup.signal },
  );
  map.on("error", (e) => {
    if (e.error?.message?.includes("WebGL"))
      toast(
        t(
          "WebGL diperlukan. Aktifkan akselerasi grafis.",
          "WebGL이 필요합니다. 그래픽 가속을 활성화하세요.",
          "WebGL required. Enable graphics acceleration.",
        ),
      );
  });
  function declutterMarkers() {
    const occupied = [];
    const rank = (x) =>
      hasSpotSelection && sameSpot(x.place, selected)
        ? -1
        : x.type === "mosque"
          ? 0
          : x.type === "resident"
            ? 1
            : 2;
    const ordered = [...markers].sort((a, b) => rank(a) - rank(b));
    for (const entry of ordered) {
      const el = entry.marker.getElement();
      const compact = setLabelCompact(el, map.getZoom());
      const type = entry.type === "resident" ? "warga" : entry.type;
      if (
        !visibility[type] ||
        (entry.type === "mosque" &&
          map.getZoom() > 19.5 &&
          el.dataset.selected !== "true")
      ) {
        setLabelVisible(el, false);
        continue;
      }
      const p = map.project(entry.marker.getLngLat());
      const width = compact
          ? 42
          : Math.min(
              (el.querySelector(".place-name")?.scrollWidth || 126) + 44,
              284,
            ),
        height = 38;
      const rect = {
        x: p.x - width / 2,
        y: p.y - height,
        w: width + 14,
        h: height + 12,
      };
      const overlaps = occupied.some(
        (r) =>
          rect.x < r.x + r.w &&
          rect.x + rect.w > r.x &&
          rect.y < r.y + r.h &&
          rect.y + rect.h > r.y,
      );
      setLabelVisible(el, !overlaps);
      if (!overlaps) occupied.push(rect);
    }
  }
  // Keep label collisions up to date during zoom instead of snapping at its end.
  let labelFrame = null;
  map.on("move", () => {
    if (labelFrame !== null) return;
    labelFrame = requestAnimationFrame(() => {
      labelFrame = null;
      if (!destroyed) declutterMarkers();
    });
  });
  map.on("moveend", declutterMarkers);
  map.on("idle", declutterMarkers);

  async function loadBuildingSurveys() {
    try {
      const r = await early.surveys;
      if (r.ok) buildingSurveys = normalizeBuildingSurveys(await r.json());
      const stored = localStorage.getItem("kaf-building-surveys");
      if (stored) {
        const imported = normalizeBuildingSurveys(JSON.parse(stored));
        const merged = new Map(
          buildingSurveys.map((record) => [record.id, record]),
        );
        imported.forEach((record) => merged.set(record.id, record));
        buildingSurveys = [...merged.values()];
      }
    } catch {
      if (!destroyed)
        toast(
          t(
            "Data geometri terukur tidak tersedia",
            "실측 근거 도형을 불러오지 못했습니다",
            "Measured geometry data unavailable",
          ),
        );
    }
  }
  async function loadOfficialOutlines() {
    try {
      const response = await early.outlines;
      if (!response.ok || destroyed) return;
      const data = await response.json();
      if (destroyed) return;
      officialOutlineCount = data.features.length;
      officialOutlineFeatures = data.features;
      for (const feature of data.features)
        Object.assign(
          feature.properties,
          buildingAppearance(feature.properties),
        );
      for (const feature of data.features)
        officialFootprints.set(feature.properties.id, feature.geometry);
      map.addSource("official-outlines", {
        type: "geojson",
        data: featureCollection([]),
        promoteId: "id",
        attribution: "국토교통부 · VWorld GIS건물통합정보 · CC BY",
      });
      map.addLayer(
        {
          id: "official-outlines",
          type: "fill-extrusion",
          source: "official-outlines",
          paint: {
            "fill-extrusion-color": miniatureReady
              ? residentColor
              : PLACEHOLDER_VOLUME,
            "fill-extrusion-height": volumeHeight,
            "fill-extrusion-opacity": miniatureReady ? 0 : 0.9,
          },
        },
        "mosque-three",
      );
      bindOfficialInteraction("official-outlines");
    } catch (error) {
      if (!destroyed) console.warn("Official outlines unavailable", error);
    }
  }
  const homesBySurvey = new Map();
  function bindOfficialInteraction(layer) {
    map.on("mousemove", layer, (event) => {
      if (map.isMoving()) return;
      const f = event.features[0];
      map.getCanvas().style.cursor = "pointer";
      if (event.originalEvent.target?.closest?.(".poi")) {
        $("#hover-label").style.display = "none";
        return;
      }
      const id = String(f.properties.id);
      const home = visibility.warga && homesBySurvey.get(id);
      const properties = buildingViews.get(id)?.properties || f.properties;
      $("#hover-label").textContent = placeHoverLabel(
        home || { type: "building", properties },
        lang,
      );
      $("#hover-label").style.cssText =
        `display:block;left:${event.point.x + 12}px;top:${event.point.y - 30}px`;
      if (officialHovered)
        map.setFeatureState(officialHovered, { hover: false });
      officialHovered = { source: layer, id: String(f.properties.id) };
      map.setFeatureState(officialHovered, { hover: true });
    });
    map.on("mouseleave", layer, () => {
      map.getCanvas().style.cursor = "";
      $("#hover-label").style.display = "none";
      if (officialHovered)
        map.setFeatureState(officialHovered, { hover: false });
      officialHovered = null;
    });
    map.on("click", layer, (event) => {
      if (placingResident) return;
      if (pickSceneModel(event)) return;
      const f = event.features[0];
      const assumption = assumedBuildings.find(
        (feature) => feature.properties.id === String(f.properties.id),
      );
      if (assumption?.properties.role === "mosque") {
        if (visibility.mosque && !blenderMosque) showDetail(mosque);
        return;
      }
      const home = residentHomes.find(
        (home) => home.surveyId === String(f.properties.id),
      );
      if (home) {
        showHomeDetail(home);
        return;
      }
      showDetail({
        id: f.properties.id,
        type: "building",
        name:
          [f.properties.name, f.properties.block].filter(Boolean).join(" ") ||
          f.properties.address,
        address: f.properties.address,
        properties: {
          ...f.properties,
          official: true,
          height: f.properties.renderHeightM,
          heightSource: f.properties.heightKind,
          assumed: false,
        },
        coords: [event.lngLat.lng, event.lngLat.lat],
      });
    });
  }
  // MapLibre can dispatch one pointer click to the map and several GIS layers.
  const handledClicks = new WeakSet();
  function pickSceneModel(event) {
    const pointer = event.originalEvent || event;
    if (handledClicks.has(pointer)) return true;
    if (activeMapMode !== "three" || !mosqueLayer.camera)
      return false;
    const canvas = map.getCanvas();
    const x = (event.point.x / canvas.clientWidth) * 2 - 1;
    const y = 1 - (event.point.y / canvas.clientHeight) * 2;
    const inverse = mosqueLayer.camera.projectionMatrix.clone().invert();
    const near = new THREE.Vector3(x, y, -1).applyMatrix4(inverse);
    const far = new THREE.Vector3(x, y, 1).applyMatrix4(inverse);
    const ray = new THREE.Raycaster(near, far.sub(near).normalize());
    if (
      visibility.mosque && !showDemoModels &&
      hitsMosque(ray, blenderMosque, [
        diorama?.buildings, residentModelGroup, assumedResidentGroup, laneModel,
      ])
    ) {
      handledClicks.add(pointer);
      showDetail(mosque);
      return true;
    }
    if (!visibility.warga) return false;
    if (laneModel?.visible) {
      const [hit] = ray.intersectObject(laneModel, true);
      const view = buildingViews.get(hit?.object.userData.laneId);
      if (view) {
        const check = new THREE.Raycaster(near, ray.ray.direction, 0, hit.distance);
        const blocked = [diorama?.buildings, residentModelGroup, assumedResidentGroup]
          .some(group => group?.visible && check.intersectObject(group, true).length);
        if (!blocked) {
          handledClicks.add(pointer);
          const info = view.properties;
          showDetail({
            id: info.id, type: "building", name: info.name || info.address || t("Bangunan sekitar", "주변 건물", "Nearby building"),
            address: info.address,
            properties: { ...info, official: true, height: info.renderHeightM,
              heightSource: info.heightKind, assumed: info.heightEstimated },
            coords: [event.lngLat.lng, event.lngLat.lat],
          });
          return true;
        }
      }
    }
    const hits = ray.intersectObjects(
      [
        ...(residentModelGroup?.children || []),
        ...(assumedResidentGroup?.children || []),
      ],
      false,
    );
    const home =
      hits.length &&
      residentHomes.find(
        (p) => homeSurveyId(p) === hits[0].object.userData.buildingSurvey,
      );
    if (!home) return false;
    handledClicks.add(pointer);
    showHomeDetail(home);
    return true;
  }
  map.on("click", (event) => {
    if (!placingResident) pickSceneModel(event);
  });
  async function updateMiniature() {
    if (
      // Build once, after all startup data: earlier builds were thrown away.
      !initialDataReady ||
      !diorama ||
      !buildingViews.size ||
      miniatureBuilding ||
      renderedMiniatureVersion === miniatureVersion
    )
      return;
    miniatureBuilding = true;
    const version = miniatureVersion;
    $("#kakao-status").textContent = "Membentuk miniatur GIS…";
    try {
      const built = await diorama.rebuild(
        uniqueBuildingFeatures([...buildingViews.values()]),
      );
      if (destroyed || !built) return;
      miniatureReady = true;
      renderedMiniatureVersion = version;
      for (const id of ["official-volumes", "official-outlines"])
        if (map.getLayer(id))
          map.setPaintProperty(id, "fill-extrusion-opacity", 0);
      applyResidentHighlights();
      if (activeMapMode === "three")
        $("#kakao-status").textContent = "Miniatur GIS · Three.js";
      map.triggerRepaint();
    } finally {
      miniatureBuilding = false;
      revealLoadedMap();
      if (
        !destroyed &&
        version !== miniatureVersion &&
        activeMapMode === "three"
      )
        updateMiniature();
    }
  }
  function updateSurveyUI() {
    if (buildingSurveys.length)
      $("#load-state").textContent = t(
        `${((buildingStats?.official || 0) + (buildingStats?.model || 0) + (buildingStats?.estimated || 0)).toLocaleString()} bangunan 3D · ${(buildingStats?.model || 0).toLocaleString()} tinggi model VWorld · ${(buildingStats?.estimated || 0).toLocaleString()} tinggi estimasi · ${(buildingStats?.deferred || 0).toLocaleString()} struktur ditunda`,
        `3D 건물 ${((buildingStats?.official || 0) + (buildingStats?.model || 0) + (buildingStats?.estimated || 0)).toLocaleString()}개 · VWorld 모델 높이 ${(buildingStats?.model || 0).toLocaleString()}개 · 추정 높이 ${(buildingStats?.estimated || 0).toLocaleString()}개 · 소형 구조물 보류 ${buildingStats?.deferred || 0}개`,
        `${((buildingStats?.official || 0) + (buildingStats?.model || 0) + (buildingStats?.estimated || 0)).toLocaleString()} 3D buildings · ${(buildingStats?.model || 0).toLocaleString()} VWorld model heights · ${(buildingStats?.estimated || 0).toLocaleString()} estimated heights · ${buildingStats?.deferred || 0} deferred`,
      );
  }

  function refreshBuildingStyles() {
    const features = [
      ...buildingSurveys.map((record) => ({
        type: "Feature",
        geometry: record.geometry,
        properties: { ...record, geometry: undefined },
      })),
      ...officialOutlineFeatures,
      ...stationEastFeatures,
      ...assemblyFeatures,
    ];
    const categories = new Map();
    for (const place of facilities.filter(
      (p) =>
        p.localizedName ||
        [
          "school",
          "hospital",
          "police",
          "townhall",
          "embassy",
          "library",
          "marketplace",
          "community_centre",
          "station",
          "subway",
        ].includes(p.amenity),
    )) {
      const id =
        place.surveyId ||
        matchSpotBuilding(features, place.coords)?.properties.id;
      if (id)
        categories.set(id, place.amenity === "school" ? "school" : "facility");
    }
    homesBySurvey.clear();
    for (const home of residentHomes) {
      const id = homeSurveyId(home);
      if (!id) continue;
      categories.set(id, "home");
      homesBySurvey.set(id, home);
    }
    for (const feature of assumedBuildings)
      if (feature.properties.role === "mosque")
        categories.set(feature.properties.id, "mosque");
    buildingViews.clear();
    const deferredBuildings = [];
    // Lookups by id: scanning every home/assumption per building was O(n²).
    const assumptionsById = new Map(
      assumedBuildings.map((f) => [f.properties.id, f]),
    );
    for (const feature of features) {
      const id = feature.properties.id;
      if (
        STATION_EAST_REPLACED_IDS.includes(id) ||
        ASSEMBLY_REPLACED_IDS.includes(id)
      )
        continue;
      const assumption = assumptionsById.get(id);
      const decision = buildingRenderDecision(feature, {
        protectedBuilding: Boolean(assumption) || homesBySurvey.has(id),
      });
      if (!decision.visible) {
        deferredBuildings.push({ id, reason: decision.reason });
        continue;
      }
      const appearance = buildingAppearance(feature.properties, {
        category: isStationEastBuilding(id) ? "apartment" : categories.get(id),
      });
      if (blenderMosque && hasDedicatedExterior(assumption)) {
        appearance.renderHeightM = MOSQUE_HEIGHT;
        appearance.heightKind = "vworld-3d-model";
        appearance.heightEstimated = false;
        appearance.mosqueLod4 = true;
      }
      if (id === TIMES_SQUARE_ID || id === SINGIL_ID) {
        appearance.renderHeightM = id === SINGIL_ID ? SINGIL_HEIGHT : TIMES_SQUARE_HEIGHT;
        appearance.heightKind = "vworld-3d-model";
        appearance.heightEstimated = false;
      }
      // No registry height: use the floor count read from a reviewed photo.
      const observedFloors = facadePhotoMatch(id)?.floorsObserved;
      if (appearance.heightEstimated && observedFloors > 0) {
        const estimate = estimatedDisplayHeight(
          { floors: observedFloors },
          categories.get(id) || buildingCategory(feature.properties),
        );
        Object.assign(appearance, estimate, {
          heightEstimateBasis: `${estimate.heightEstimateBasis} · photo floor count`,
        });
      }
      if (isKbriBuilding(id)) {
        appearance.renderHeightM = KBRI_MODEL_HEIGHT_M;
        appearance.heightKind = "vworld-3d-model";
        appearance.heightEstimated = false;
      }
      const properties = {
        ...feature.properties,
        ...appearance,
        // Assumed height alone does not require a second, solid overlay model.
        // Street replacements are applied below once their GLB is ready.
        customModel:
          hasDedicatedExterior(assumption) && appearance.renderHeightM > 0,
      };
      if (inFacadePilot({ geometry: feature.geometry, properties }))
        properties.facadeStyle = facadeProfile(properties).key;
      const view = {
        type: "Feature",
        geometry: blenderMosque ? remainingShopGeometry(feature) : feature.geometry,
        properties,
      };
      const streetView = laneModel ? laneFeature(view) : view;
      buildingViews.set(id, blockView(streetView, singilBlocks?.buildings.get(id)));
      if (laneModel && id === westRow) {
        const west = westFeature(view);
        buildingViews.set(west.properties.id, west);
      }
    }
    if (singilBlocks) {
      for (const [id, mesh] of singilBlocks.buildings) {
        mesh.visible = buildingViews.get(id)?.properties.lanePart === "Singil";
        // Raycaster also tests invisible meshes.
        mesh.layers.set(mesh.visible ? 0 : 31);
      }
    }
    const uniqueViews = uniqueBuildingFeatures([...buildingViews.values()]);
    const uniqueCounts = {
      official: 0,
      model: 0,
      estimated: 0,
      unavailable: 0,
    };
    for (const f of uniqueViews)
      uniqueCounts[
        f.properties.renderHeightM > 0
          ? f.properties.heightEstimated
            ? "estimated"
            : f.properties.heightKind === "vworld-3d-model"
              ? "model"
              : "official"
          : "unavailable"
      ]++;
    buildingStats = {
      ...uniqueCounts,
      total: uniqueViews.length,
      deferred: deferredBuildings.length,
    };
    root.dataset.deferredBuildings = String(deferredBuildings.length);
    root.dataset.unavailableHeights = String(uniqueCounts.unavailable);
    root.dataset.estimatedHeights = String(uniqueCounts.estimated);
    miniatureVersion++;
    if (activeMapMode === "three") updateMiniature();
    if (map.getSource("official-outlines"))
      map
        .getSource("official-outlines")
        .setData(
          featureCollection(
            [
              ...officialOutlineFeatures,
              ...stationEastFeatures,
              ...assemblyFeatures,
            ]
              .map((f) => buildingViews.get(f.properties.id))
              .filter(Boolean),
          ),
        );
    const unmeasured = featureCollection(
      uniqueViews.filter((f) => !(f.properties.renderHeightM > 0)),
    );
    if (map.getSource("unmeasured-footprints"))
      map.getSource("unmeasured-footprints").setData(unmeasured);
    else {
      map.addSource("unmeasured-footprints", {
        type: "geojson",
        data: unmeasured,
        promoteId: "id",
      });
      map.addLayer(
        {
          id: "unmeasured-footprints",
          type: "fill",
          source: "unmeasured-footprints",
          paint: {
            "fill-color": "#768b98",
            "fill-opacity": 0.28,
            "fill-outline-color": "#526d7d",
          },
        },
        "mosque-three",
      );
      bindOfficialInteraction("unmeasured-footprints");
    }
  }
  function updateSurveyModels() {
    refreshBuildingStyles();
    if (map.getLayer("mosque-three") && buildingSurveys.length) {
      const data = {
        type: "FeatureCollection",
        features: buildingSurveys
          .map((r) => buildingViews.get(r.id))
          .filter(Boolean),
      };
      if (map.getSource("official-volumes"))
        map.getSource("official-volumes").setData(data);
      else {
        map.addSource("official-volumes", {
          type: "geojson",
          data,
          promoteId: "id",
          attribution: "국토교통부 · VWorld GIS건물통합정보 · CC BY",
        });
        map.addLayer(
          {
            id: "official-volumes",
            type: "fill-extrusion",
            source: "official-volumes",
            paint: {
              // Neutral placeholder while the miniature builds, so the swap is calm.
              "fill-extrusion-color": miniatureReady
                ? residentColor
                : PLACEHOLDER_VOLUME,
              "fill-extrusion-height": volumeHeight,
              "fill-extrusion-opacity": miniatureReady ? 0 : 0.9,
            },
          },
          "mosque-three",
        );
        bindOfficialInteraction("official-volumes");
      }
    }
    if (mosqueSurveyGroup && !blenderMosque) {
      for (const mesh of [...mosqueSurveyGroup.children]) {
        mosqueSurveyGroup.remove(mesh);
        disposeBuilding(mesh);
      }
      const reference = assumedBuildings.find(
        (f) => f.properties.role === "mosque",
      );
      const view = reference && buildingViews.get(reference.properties.id);
      if (view?.properties.renderHeightM > 0)
        mosqueSurveyGroup.add(
          createPhotoMosque(
            {
              ...reference,
              properties: {
                ...reference.properties,
                heightM: view.properties.renderHeightM,
              },
            },
            CENTER,
          ),
        );
    }
    if (assumedResidentGroup) {
      for (const mesh of [...assumedResidentGroup.children]) {
        assumedResidentGroup.remove(mesh);
        disposeBuilding(mesh);
      }
      // Legacy assumed volumes stay disabled; only documented positive heights
      // can enter the main facade/window renderer.
    }
    updateResidentModels();
    updateSurveyUI();
    applyResidentHighlights();
    emitStats();
    if (selected.type === "mosque" && $("#detail").style.display === "block")
      showDetail(mosque, { sparkle: false });
  }
  updateSurveyUI();
  setMapMode("three");
  // Static copy ships in Indonesian; apply the Korean default once at mount.
  updateLanguage();
  return () => {
    destroyed = true;
    cancelLoadingRender();
    pageLoading.destroy();
    spotCamera.destroy();
    detailMotion.destroy();
    spotJourney.clear();
    kakaoBridge?.destroy();
    diorama?.dispose();
    requests.abort();
    eventCleanup.abort();
    clearInterval(clockInterval);
    clearInterval(weatherInterval);
    clearTimeout(toastTimer);
    cancelAnimationFrame(interiorFrame);
    cancelAnimationFrame(lightingFrame);
    interiorObserver?.disconnect();
    interiorControls?.dispose();
    for (const entry of markers) entry.marker.remove();
    placementPreview?.remove();
    outsideResidentMarker?.remove();
    for (const scene of [mosqueLayer.scene, interiorScene])
      scene?.traverse((object) => {
        if (object.isInstancedMesh) object.dispose(); // instance matrix buffers
        object.geometry?.dispose();
        const materials = object.material ? [object.material].flat() : [];
        for (const material of materials) {
          for (const value of Object.values(material))
            if (value?.isTexture) value.dispose(); // map, emissiveMap, …
          material.dispose();
        }
      });
    interiorRenderer?.dispose();
    mosqueLayer.renderer?.dispose();
    root.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    interiorRenderer?.domElement.remove();
    map.remove();
  };
}
