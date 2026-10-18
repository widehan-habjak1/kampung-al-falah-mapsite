import * as maplibregl from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
maplibregl.setWorkerUrl(mapWorkerUrl);
import * as THREE from "three";
import { normalizeBuildingSurveys, createSurveyMesh } from "./surveyModels.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CENTER, BOUNDS, mosque, facilityTips } from "../data.js";
import {
  normalizeResidents,
  validCoordinates,
  groupHomes,
  residentStats,
} from "../residents.js";
export function mountKampungMap(root) {
  let buildingSurveys = [],
    officialOutlineCount = 0,
    showDemoModels = false,
    outsideResidentMarker;
  let destroyed = false;
  const requests = new AbortController();
  const eventCleanup = new AbortController();
  let toastTimer;
  const $ = (s) => root.querySelector(s);
  let lang = "id",
    selected = mosque,
    weather = null;
  let buildings = [],
    facilities = [],
    residents = [],
    markers = [];
  let localResidentSeed = [],
    residentHomes = [],
    placingResident = null,
    placementPreview = null;
  const visibility = { mosque: true, warga: true, facility: true, park: true };
  const words = {
    id: {
      community: "DEKAT DI PETA, DEKAT DI HATI",
      title: "Satu kampung.<br>Banyak cerita.",
      intro:
        "Jelajahi rumah, tempat, dan kehidupan di sekitar Masjid Al-Falah.",
      explore: "JELAJAHI KAWASAN",
      all: "Seluruh Kampung",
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
      demo: "Model eksterior & interior berupa ilustrasi demo",
      drag: "Drag untuk menjelajah",
      zoom: "Scroll untuk zoom",
      rotate: "Klik kanan + drag untuk putar",
      footer: "Sebuah peta, sejuta silaturahmi.",
      sources: "Sumber & akurasi data",
      interiorDemo: "INTERIOR · DEMO ILUSTRATIF",
      interiorNote: "Bukan denah asli. Drag untuk memutar, scroll untuk zoom.",
    },
    ko: {
      community: "지도에서 가깝게, 마음은 더 가깝게",
      title: "하나의 동네.<br>다양한 이야기.",
      intro: "알팔라 마스지드 주변의 집, 장소, 일상을 둘러보세요.",
      explore: "동네 둘러보기",
      all: "동네 전체",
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
      demo: "외관과 내부는 실제 도면이 아닌 데모입니다",
      drag: "드래그로 이동",
      zoom: "휠로 확대·축소",
      rotate: "우클릭 + 드래그로 회전",
      footer: "하나의 지도, 수많은 연결.",
      sources: "출처 및 데이터 정확도",
      interiorDemo: "내부 · 예시 데모",
      interiorNote: "실제 도면이 아닙니다. 드래그로 회전하고 휠로 확대하세요.",
    },
    en: {
      community: "CLOSER ON THE MAP, CLOSER AT HEART",
      title: "One neighborhood.<br>Many stories.",
      intro:
        "Explore the homes, places, and everyday life around Al-Falah Mosque.",
      explore: "EXPLORE THE NEIGHBORHOOD",
      all: "Entire neighborhood",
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
      demo: "Exterior & interior are illustrative demo models",
      drag: "Drag to explore",
      zoom: "Scroll to zoom",
      rotate: "Right-click + drag to rotate",
      footer: "One map. Countless connections.",
      sources: "Sources & data accuracy",
      interiorDemo: "INTERIOR · ILLUSTRATIVE DEMO",
      interiorNote:
        "Not the actual floor plan. Drag to rotate, scroll to zoom.",
    },
  };
  const t = (id, ko, en) => ({ id, ko, en })[lang];
  function toast(s) {
    $("#toast").textContent = s;
    $("#toast").style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("#toast").style.display = "none"), 4500);
  }
  const map = new maplibregl.Map({
    container: $("#map"),
    style: {
      version: 8,
      glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
      sources: {
        base: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://openfreemap.org">OpenFreeMap</a>',
        },
      },
      layers: [
        {
          id: "ground",
          type: "background",
          paint: { "background-color": "#e6ecdf" },
        },
        {
          id: "base",
          type: "raster",
          source: "base",
          paint: { "raster-opacity": 0.72, "raster-saturation": -0.8 },
        },
      ],
    },
    center: [126.9138, 37.5118],
    zoom: 15.8,
    pitch: 54,
    bearing: -25,
    maxBounds: [
      [126.865, 37.47],
      [126.96, 37.55],
    ],
    minZoom: 12,
    maxZoom: 20,
    antialias: true,
  });
  map.addControl(
    new maplibregl.ScaleControl({ maxWidth: 90, unit: "metric" }),
    "bottom-left",
  );
  let mosqueLayer,
    mosqueMesh,
    ring,
    natureGroup,
    rainPoints,
    residentModelGroup,
    mosqueSurveyGroup;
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
  mosqueLayer = {
    id: "mosque-three",
    type: "custom",
    renderingMode: "3d",
    onAdd(map, gl) {
      this.map = map;
      this.camera = new THREE.Camera();
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x516145, 2.4));
      const sun = new THREE.DirectionalLight(0xfff2ce, 2.4);
      sun.position.set(-80, 130, -100);
      this.scene.add(sun);
      mosqueMesh = createMosque();
      mosqueMesh.rotation.y = 0.4;
      this.scene.add(mosqueMesh);
      mosqueSurveyGroup = new THREE.Group();
      this.scene.add(mosqueSurveyGroup);
      natureGroup = new THREE.Group();
      this.scene.add(natureGroup);
      residentModelGroup = new THREE.Group();
      this.scene.add(residentModelGroup);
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
    },
    render(gl, matrix) {
      const scale = unit;
      const m = new THREE.Matrix4().fromArray(
        matrix.defaultProjectionData?.mainMatrix || matrix,
      );
      const local = new THREE.Matrix4()
        .makeTranslation(coordinate.x, coordinate.y, coordinate.z)
        .scale(new THREE.Vector3(scale, -scale, scale))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      this.camera.projectionMatrix = m.multiply(local);
      natureGroup.visible = visibility.park;
      residentModelGroup.visible = visibility.warga;
      rainPoints.visible = !!weather && weather.precipitation > 0;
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
      mosqueSurveyGroup.visible = visibility.mosque && !showDemoModels;
      ring.visible = visibility.mosque;
      this.renderer.resetState();
      this.renderer.render(this.scene, this.camera);
      this.map.triggerRepaint();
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
  function osmFeatures(elements) {
    return elements
      .filter((e) => e.tags?.building && e.geometry?.length >= 4)
      .map((e) => {
        const h =
          parseFloat(e.tags.height) ||
          parseFloat(e.tags["building:levels"]) * 3.1 ||
          9;
        return {
          type: "Feature",
          id: e.id,
          properties: {
            id: e.id,
            name: e.tags.name || "",
            height: Math.min(Math.max(h, 3), 150),
            heightSource:
              e.tags.height || e.tags["building:levels"] ? "osm" : "estimated",
            address: [e.tags["addr:street"], e.tags["addr:housenumber"]]
              .filter(Boolean)
              .join(" "),
            kind: e.tags.building,
          },
          geometry: {
            type: "Polygon",
            coordinates: [e.geometry.map((p) => [p.lon, p.lat])],
          },
        };
      });
  }
  function marker(p) {
    const el = document.createElement("button");
    el.className =
      "poi " +
      (p.type === "mosque"
        ? "masjid-marker"
        : p.type === "home"
          ? "resident-marker"
          : "");
    const icon = document.createElement("i");
    icon.textContent =
      p.type === "mosque" ? "☪" : p.type === "park" ? "♧" : "⌂";
    const label =
      p.coordinateSource?.precision === "site"
        ? p.name +
          " · " +
          t(
            "rujukan alamat, blok A belum pasti",
            "주소 대표점 · A동 미확인",
            "address reference · A block unverified",
          )
        : p.name;
    if (p.coordinateSource?.precision === "site")
      el.classList.add("provisional-marker");
    el.append(icon, document.createTextNode(label));
    el.setAttribute("aria-label", label);
    el.onclick = (e) => {
      e.stopPropagation();
      if (placingResident) return;
      showDetail(p);
      map.flyTo({
        center: p.coords,
        zoom: Math.max(map.getZoom(), 17.5),
        pitch: 55,
        duration: 1000,
      });
    };
    const m = new maplibregl.Marker({ element: el, anchor: "bottom" })
      .setLngLat(p.coords)
      .addTo(map);
    markers.push({ marker: m, type: p.type === "home" ? "resident" : p.type });
    return m;
  }
  map.on("load", async () => {
    map.addLayer(mosqueLayer);
    marker(mosque);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/map.json`, {
        signal: requests.signal,
      });
      if (!response.ok) throw Error("OSM");
      const data = await response.json();
      if (destroyed) return;
      buildings = data.buildings.map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          height: Math.max(f.properties.render_height || 9, 3),
          heightSource: "estimated",
          kind: "building",
        },
      }));
      if (data.parks.length) {
        addNature(data.parks);
        map.addSource("parks", {
          type: "geojson",
          data: featureCollection(data.parks),
        });
        map.addLayer(
          {
            id: "parks",
            type: "fill",
            source: "parks",
            paint: { "fill-color": "#a6b879", "fill-opacity": 0.65 },
          },
          "mosque-three",
        );
      }
      map.addSource("buildings", {
        type: "geojson",
        data: featureCollection(buildings),
      });
      map.addLayer(
        {
          id: "buildings-3d",
          type: "fill-extrusion",
          source: "buildings",
          paint: {
            "fill-extrusion-color-transition": { duration: 250 },
            "fill-extrusion-color": [
              "case",
              ["boolean", ["feature-state", "hover"], false],
              "#d6b74b",
              [
                "match",
                ["get", "kind"],
                "school",
                "#95b0ac",
                "hospital",
                "#98b7bd",
                "apartments",
                "#b5c5b5",
                "#c5cebb",
              ],
            ],
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-base": 0,
            "fill-extrusion-opacity": 0.94,
            "fill-extrusion-vertical-gradient": true,
          },
        },
        "mosque-three",
      );
      facilities = data.facilities
        .filter((f) => f.properties.name)
        .map((f) => ({
          id: f.id,
          type: f.properties.subclass === "park" ? "park" : "facility",
          name: f.properties["name:en"] || f.properties.name,
          ko: f.properties.name,
          coords: f.geometry.coordinates,
          amenity: f.properties.subclass,
          address: "",
        }));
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
              /시장|신길[1-4]동 주민센터|영등포본동주민센터/.test(p.ko),
            )
            .slice(0, 8),
        )
        .filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i)
        .forEach(marker);
      $("#load-state").textContent = t(
        `${buildings.length.toLocaleString()} bangunan · OSM`,
        `건물 윤곽 ${buildings.length.toLocaleString()}개 · OSM`,
        `${buildings.length.toLocaleString()} buildings · OSM`,
      );
      setupBuildingInteraction();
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
    await loadOfficialOutlines();
    updateSurveyModels();
    if (destroyed) return;
    await initializeResidents();
    if (!destroyed) loadResidents();
  });
  let hovered = null;
  function setupBuildingInteraction() {
    map.on("mousemove", "buildings-3d", (e) => {
      map.getCanvas().style.cursor = "pointer";
      if (hovered !== null)
        map.setFeatureState(
          { source: "buildings", id: hovered },
          { hover: false },
        );
      hovered = e.features[0].id;
      map.setFeatureState(
        { source: "buildings", id: hovered },
        { hover: true },
      );
      $("#hover-label").textContent =
        e.features[0].properties.name ||
        t(
          "Bangunan · klik untuk detail",
          "건물 · 클릭하여 상세 보기",
          "Building · click for details",
        );
      $("#hover-label").style.cssText =
        `display:block;left:${e.point.x + 12}px;top:${e.point.y - 30}px`;
    });
    map.on("mouseleave", "buildings-3d", () => {
      if (hovered !== null)
        map.setFeatureState(
          { source: "buildings", id: hovered },
          { hover: false },
        );
      hovered = null;
      map.getCanvas().style.cursor = "";
      $("#hover-label").style.display = "none";
    });
    map.on("click", "buildings-3d", (e) => {
      if (placingResident) return;
      const f = e.features[0];
      showDetail({
        id: f.id,
        type: "building",
        name:
          f.properties.name ||
          t("Bangunan di kampung", "동네 건물", "Neighborhood building"),
        ko: "",
        address:
          f.properties.address ||
          t(
            "Alamat belum tercatat di OSM",
            "OSM 주소 미등록",
            "Address not recorded in OSM",
          ),
        properties: f.properties,
        coords: [e.lngLat.lng, e.lngLat.lat],
      });
    });
  }
  function showDetail(p) {
    if (p.type === "home") {
      showHomeDetail(p);
      return;
    }
    selected = p;
    $("#detail").style.display = "block";
    $("#detail-name").textContent = p.name;
    $("#detail-ko").textContent = p.ko || "";
    $("#detail-address").textContent =
      "⌖ " +
      (p.address ||
        (p.coords ? p.coords.map((x) => x.toFixed(5)).join(", ") : "—"));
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
        ? "● MASJID & KOMUNITAS"
        : p.type === "resident"
          ? t("● RUMAH WARGA", "● 주민 주택", "● RESIDENT HOME")
          : p.type === "facility"
            ? t("● FASILITAS UMUM", "● 주요 시설", "● PUBLIC FACILITY")
            : p.properties?.official
              ? "● GIS · VWorld"
              : t("● BANGUNAN · OSM", "● 건물 · OSM", "● BUILDING · OSM");
    $("#detail-extra").replaceChildren();
    if (p.type === "mosque") {
      $("#detail-description").textContent = p.description[lang];
      $("#detail-note").textContent = buildingSurveys.some(
        (r) => r.role === "mosque",
      )
        ? t(
            "Volume bersumber · interior tetap demo",
            "근거 기반 외곽·높이 · 내부는 별도 데모",
            "Source-backed volume · interior remains a demo",
          )
        : t(
            "Denah luar / tinggi masjid belum tersedia",
            "마스지드 외곽·높이 미확보 · 모델 대기",
            "Mosque outline / height unavailable · model pending",
          );
    } else if (p.type === "resident") {
      renderResidentDetail(p);
    } else if (p.type === "facility" || p.type === "park") {
      $("#detail-description").textContent = (facilityTips[p.amenity] ||
        facilityTips.default)[lang];
      $("#detail-extra").textContent =
        t("TMI: nama lokal tercatat sebagai ", "현지 이름: ", "Local name: ") +
        p.ko;
      const a = document.createElement("a");
      a.href = "https://map.naver.com/p/search/" + encodeURIComponent(p.ko);
      a.target = "_blank";
      a.rel = "noreferrer";
      a.textContent = t(
        "Buka di Naver Maps ↗",
        "네이버 지도에서 확인 ↗",
        "Open in Naver Maps ↗",
      );
      a.style.display = "block";
      $("#detail-extra").append(a);
      $("#detail-note").textContent = t(
        "Sumber: OpenStreetMap · layanan perlu dikonfirmasi",
        "출처: OpenStreetMap · 운영 정보 확인 필요",
        "Source: OpenStreetMap · confirm services",
      );
    } else {
      $("#detail-description").textContent = t(
        "Belum ada data warga KAF untuk bangunan ini. Bangunan di peta tidak berarti rumah anggota KAF.",
        "이 건물에 등록된 KAF 주민 정보가 없습니다. 지도 건물이 KAF 주민 주택을 의미하지는 않습니다.",
        "No KAF resident record for this building. A building on this map does not imply KAF residency.",
      );
      $("#detail-extra").textContent =
        t("Tinggi: ", "높이: ", "Height: ") +
        (p.properties.height > 0 ? p.properties.height : "—") +
        " m · " +
        (p.properties.heightSource === "estimated"
          ? t(
              "perkiraan, bukan survei",
              "추정값, 실측 아님",
              "estimated, not surveyed",
            )
          : p.properties.official
            ? t(
                "대장 높이 · VWorld",
                "대장 높이 · VWorld",
                "Register height · VWorld",
              )
            : "OSM");
      if (p.properties.official && !p.properties.height)
        $("#detail-extra").textContent = t(
          "Tinggi tidak tersedia · hanya denah resmi",
          "높이 미기재 · 공식 외곽선만 표시",
          "Height missing · official outline only",
        );
      $("#detail-note").textContent = p.properties.official
        ? `국토교통부 GIS건물통합정보 · CC BY · 2026-10-09 · ID ${p.id}`
        : "Feature ID " + p.id;
    }
  }
  $("#close-detail").onclick = () => ($("#detail").style.display = "none");
  const areaViews = {
    all: { center: [126.912, 37.509], zoom: 14.9, pitch: 50, bearing: -25 },
    singil: { center: [126.914, 37.5055], zoom: 15.2, pitch: 55, bearing: -20 },
    yeong: { center: [126.9065, 37.5138], zoom: 15.7, pitch: 55, bearing: 10 },
  };
  root.querySelectorAll("[data-area]").forEach(
    (b) =>
      (b.onclick = () => {
        root
          .querySelectorAll("[data-area]")
          .forEach((x) => x.classList.toggle("active", x === b));
        map.flyTo({ ...areaViews[b.dataset.area], duration: 1400 });
      }),
  );
  $("#home").onclick = () => {
    map.flyTo({
      center: CENTER,
      zoom: 18,
      pitch: 58,
      bearing: -25,
      duration: 1400,
    });
    showDetail(mosque);
  };
  $("#zoom-in").onclick = () => map.zoomIn();
  $("#zoom-out").onclick = () => map.zoomOut();
  $("#north").onclick = () => map.easeTo({ bearing: 0 });
  $("#tilt").onclick = () => {
    const flat = map.getPitch() < 5;
    map.easeTo({ pitch: flat ? 55 : 0, duration: 800 });
    $("#tilt").textContent = flat ? "2D" : "3D";
  };
  root.querySelectorAll("[data-layer]").forEach(
    (input) =>
      (input.onchange = () => {
        const key = input.dataset.layer;
        visibility[key] = input.checked;
        markers
          .filter(
            (m) => m.type === key || (key === "warga" && m.type === "resident"),
          )
          .forEach(
            (m) =>
              (m.marker.getElement().style.display = input.checked
                ? ""
                : "none"),
          );
        if (key === "warga" && map.getLayer("buildings-3d"))
          map.setLayoutProperty(
            "buildings-3d",
            "visibility",
            input.checked && !map.getLayer("official-volumes")
              ? "visible"
              : "none",
          );
        for (const id of ["official-volumes", "official-outlines"])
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
        if (key === "warga" && map.getLayer("resident-halos"))
          map.setLayoutProperty(
            "resident-halos",
            "visibility",
            input.checked ? "visible" : "none",
          );
        if (key === "warga" && map.getLayer("connections"))
          map.setLayoutProperty(
            "connections",
            "visibility",
            input.checked ? "visible" : "none",
          );
      }),
  );
  function updateLanguage() {
    document.documentElement.lang = lang;
    root.querySelectorAll("[data-i]").forEach((el) => {
      if (words[lang][el.dataset.i]) el.innerHTML = words[lang][el.dataset.i];
    });
    root
      .querySelectorAll("[data-lang]")
      .forEach((el) =>
        el.classList.toggle("selected", el.dataset.lang === lang),
      );
    $("#search").placeholder = t(
      "Cari tempat di kampung…",
      "동네 장소 검색…",
      "Search the neighborhood…",
    );
    if (buildings.length)
      $("#load-state").textContent = t(
        `${buildings.length.toLocaleString()} bangunan · OSM`,
        `건물 윤곽 ${buildings.length.toLocaleString()}개 · OSM`,
        `${buildings.length.toLocaleString()} buildings · OSM`,
      );
    showDetail(selected);
    updateResidentSummary();
    updateSurveyUI();
    updateClock();
    renderWeather();
  }
  root.querySelectorAll("[data-lang]").forEach(
    (b) =>
      (b.onclick = () => {
        lang = b.dataset.lang;
        updateLanguage();
      }),
  );
  $("#search").onkeydown = (e) => {
    if (e.key !== "Enter") return;
    const q = e.target.value.trim().toLowerCase();
    if (!q) return;
    const p = [mosque, ...facilities, ...residents].find((p) =>
      [p.name, p.ko, p.address].join(" ").toLowerCase().includes(q),
    );
    if (p) {
      showDetail(p);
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
      ][["id", "ko", "en"].indexOf(lang)][season] + " · KST";
    $("#year").textContent = now.getFullYear();
    document.body.dataset.season = season;
  }
  updateClock();
  const clockInterval = setInterval(updateClock, 30000);
  async function loadWeather() {
    try {
      const r = await fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=37.5131264&longitude=126.9147442&current=temperature_2m,is_day,precipitation,weather_code,cloud_cover&timezone=Asia%2FSeoul",
        { signal: requests.signal },
      );
      if (!r.ok) throw Error();
      weather = (await r.json()).current;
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
    $("#weather-icon").textContent =
      weather.precipitation > 0 ? "☂" : weather.is_day ? "☀" : "☾";
    $("#weather-description").textContent =
      (weather.precipitation > 0
        ? t("Hujan", "비", "Rain")
        : weather.cloud_cover > 50
          ? t("Berawan", "흐림", "Cloudy")
          : t("Cerah", "맑음", "Clear")) + " · Open-Meteo";
    const night = !weather.is_day;
    map.setPaintProperty("base", "raster-brightness-max", night ? 0.45 : 1);
    if (mosqueLayer.scene)
      mosqueLayer.scene.children[0].intensity = night ? 0.65 : 2.4;
    document.body.dataset.rain = weather.precipitation > 0 ? "true" : "false";
  }
  loadWeather();
  const weatherInterval = setInterval(loadWeather, 900000);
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
        "<h2>Sumber & akurasi data</h2>",
        "<h2>출처 및 데이터 정확도</h2>",
        "<h2>Sources & accuracy</h2>",
      ) +
        t(
          "<p>Bangunan utama: GIS건물통합정보, 국토교통부 / VWorld, 2026-10-09, CC BY. Volume memakai denah resmi dan tinggi register A16. Tanpa tinggi ditampilkan datar; fasad dan interior belum diukur.</p>",
          "<p>기본 건물은 국토교통부 브이월드 GIS건물통합정보(2026-10-09, CC BY)입니다. 공식 외곽과 A16 대장 높이로 볼륨을 만듭니다. 높이 미기재는 평면이며 입면과 내부는 실측되지 않았습니다. 아래 OSM 건물은 이전 추정 배경 데이터에 대한 설명입니다.</p>",
          "<p>Primary buildings: Ministry of Land / VWorld GIS건물통합정보, 2026-10-09, CC BY. Volumes use official outlines and A16 register heights. Missing heights are flat. Facades and interiors remain unmeasured. OSM notes below describe the legacy background.</p>",
        ) +
        t(
          "<p>Peta jalan dan jejak bangunan: OpenStreetMap. Ketinggian berasal dari OpenFreeMap dan bersifat perkiraan; bukan hasil survei. Jejak bangunan belum lengkap, terutama rumah kecil di sekitar masjid. Cakupan persegi mencakup Singil 1–4 dan Yeongdeungpobon, bukan batas administratif resmi.</p>",
          "<p>도로와 건물 윤곽은 OpenStreetMap 데이터입니다. 높이는 OpenFreeMap의 추정값이며 실측이 아닙니다. 특히 마스지드 주변 소형 주택의 건물 윤곽 데이터가 누락되어 있습니다. 사각형 범위는 신길 1~4동과 영등포본동 주변을 포함하며 공식 행정 경계가 아닙니다.</p>",
          "<p>Streets and building footprints: OpenStreetMap. Heights are estimates from OpenFreeMap, not surveyed. Footprint coverage is incomplete, especially small homes near the mosque. The rectangular study area covers Singil 1–4 and Yeongdeungpobon surroundings, not official administrative boundaries.</p>",
        ) +
        t(
          "<p>Koordinat masjid berasal dari Halal Korea. Eksterior adalah interpretasi bangunan dua lantai, bukan hasil pemindaian. Interior adalah demo, bukan denah asli. Tidak ada data pribadi warga contoh.</p>",
          "<p>마스지드 좌표는 Halal Korea에서 확인했습니다. 외관은 2층 건물의 예시이며 실측 모델이 아닙니다. 내부는 실제 도면이 아닌 데모입니다. 가상의 주민 개인정보는 넣지 않았습니다.</p>",
          "<p>Mosque coordinates: Halal Korea. The exterior is an interpretation of a two-story building, not a survey. The interior is a demo, not the real floor plan. No fictional resident personal data is included.</p>",
        ) +
        '<p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap © contributors · ODbL</a><br><a href="https://halal-korea.com/place/345/" target="_blank" rel="noreferrer">Al-Falah · address & coordinates</a><br><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo · CC BY 4.0 · model-based current weather</a><br><a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap / OpenMapTiles · OSM snapshot 2026-10-11</a></p>',
    );
  async function initializeResidents() {
    if (import.meta.env.DEV) {
      try {
        const r = await fetch("/__local/kaf-residents", {
          cache: "no-store",
          signal: requests.signal,
        });
        if (r.ok) localResidentSeed = normalizeResidents(await r.json());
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
  function readResidents() {
    let records = localResidentSeed;
    try {
      const stored = localStorage.getItem("kaf-residents");
      if (stored) records = normalizeResidents(JSON.parse(stored));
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
    return records.map((p) => ({
      ...p,
      ...(validCoordinates(locations[p.buildingId]?.coords)
        ? locations[p.buildingId]
        : {}),
    }));
  }
  function inStudyArea(coords) {
    return (
      validCoordinates(coords) &&
      coords[0] >= BOUNDS[0][0] &&
      coords[0] <= BOUNDS[1][0] &&
      coords[1] >= BOUNDS[0][1] &&
      coords[1] <= BOUNDS[1][1]
    );
  }
  function residentStatus(p) {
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
      return t("Di luar area peta", "지도 범위 밖", "Outside study area");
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
    const summary = t(
      `${stats.families} keluarga · ${stats.members} warga · ${stats.located} titik rujukan`,
      `${stats.families}가구 · ${stats.members}명 · 참조좌표 ${stats.located}가구`,
      `${stats.families} families · ${stats.members} residents · ${stats.located} reference points`,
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
  }
  function loadResidents() {
    markers
      .filter((m) => m.type === "resident")
      .forEach((m) => m.marker.remove());
    markers = markers.filter((m) => m.type !== "resident");
    residents = readResidents();
    residentHomes = groupHomes(residents).filter(
      (h) =>
        inStudyArea(h.coords) && (!h.issue || h.coordinateSource === "manual"),
    );
    updateResidentModels();
    residentHomes.forEach(marker);
    const lines = featureCollection(
      residentHomes.map((p) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: [CENTER, p.coords] },
      })),
    );
    if (map.getSource("connections"))
      map.getSource("connections").setData(lines);
    else {
      map.addSource("connections", { type: "geojson", data: lines });
      map.addLayer({
        id: "connections",
        type: "line",
        source: "connections",
        paint: {
          "line-color": "#d0ad40",
          "line-width": 2,
          "line-dasharray": [2, 3],
          "line-opacity": 0.8,
        },
      });
    }
    map.setLayoutProperty(
      "connections",
      "visibility",
      visibility.warga ? "visible" : "none",
    );
    markers
      .filter((m) => m.type === "resident")
      .forEach(
        (m) =>
          (m.marker.getElement().style.display = visibility.warga
            ? ""
            : "none"),
      );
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
      if (!showDemoModels) {
        const survey = buildingSurveys.find((record) =>
          home.surveyId
            ? record.id === home.surveyId
            : record.buildingId === home.buildingId,
        );
        if (survey && !map.getLayer("official-volumes"))
          residentModelGroup.add(createSurveyMesh(survey, CENTER));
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
    const features = residentHomes.map((p) => ({
      type: "Feature",
      id: p.id,
      properties: { name: p.name },
      geometry: { type: "Point", coordinates: p.coords },
    }));
    if (map.getSource("resident-homes"))
      map.getSource("resident-homes").setData(featureCollection(features));
    else {
      map.addSource("resident-homes", {
        type: "geojson",
        data: featureCollection(features),
      });
      map.addLayer({
        id: "resident-halos",
        type: "circle",
        source: "resident-homes",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 5, 18, 22],
          "circle-color": "#2c9d7e",
          "circle-opacity": 0.18,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#188266",
        },
      });
      map.on("click", "resident-halos", (e) => {
        if (placingResident) return;
        const p = residentHomes.find((p) => p.id === e.features[0].id);
        if (p) showHomeDetail(p);
      });
    }
    map.setLayoutProperty(
      "resident-halos",
      "visibility",
      visibility.warga ? "visible" : "none",
    );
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
  function renderResidentDetail(p) {
    $("#detail-description").textContent =
      p.notes ||
      t(
        "Alasan pindah belum diisi.",
        "이주 사유 미기재",
        "Move reason not provided.",
      );
    addDetailRow(
      t("Anggota keluarga", "가구원 수", "Household members"),
      `${p.members} ${t("orang", "명", "people")}`,
    );
    addDetailRow(t("Waktu pindah", "이주 시기", "Moved in"), p.movedAt);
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
    const matchedSurvey = buildingSurveys.find((record) =>
      p.surveyId
        ? record.id === p.surveyId
        : record.buildingId === p.buildingId,
    );
    addDetailRow(
      t("Model rumah", "주택 모델", "House model"),
      matchedSurvey
        ? t(
            "Denah luar & tinggi bersumber; fasad / interior belum disurvei.",
            "근거 있는 외곽·높이로 생성. 외관 세부·내부는 미측량.",
            "Source-backed footprint and height. Facade details and interior are not surveyed.",
          )
        : p.buildingMeasurements?.status === "official-footprint-height-missing"
          ? t(
              "Denah resmi cocok dengan ID register; tinggi tidak tercatat (0).",
              "건축물ID로 공식 외곽 대조 완료 · 대장 높이 0, 높이 미기재.",
              "Official footprint matched by register ID; height missing (0).",
            )
          : t(
              "Data geometri / tinggi belum lengkap. Model terukur belum dibuat.",
              "외곽·높이 자료 미확보. 실측 기반 모델은 아직 생성하지 않았습니다.",
              "Footprint / height evidence missing. No measured model has been created.",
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
    if (matchedSurvey)
      addDetailRow(t("Tinggi GIS resmi", "공식 GIS 높이", "Official GIS height"), `${matchedSurvey.heightM} m · VWorld A16`);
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
    const sameBuilding = residents.filter((r) => r.buildingId === p.buildingId);
    if (sameBuilding.length > 1) {
      const group = document.createElement("div");
      group.className = "family-choices";
      const label = document.createElement("span");
      label.textContent = t(
        "Satu bangunan",
        "같은 건물의 가구",
        "Households in this building",
      );
      group.append(label);
      for (const family of sameBuilding) {
        const btn = document.createElement("button");
        btn.textContent = family.name;
        btn.classList.toggle("selected", family.id === p.id);
        btn.onclick = () => showDetail(family);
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
  function showHomeDetail(home) {
    const current =
      selected?.type === "resident" &&
      home.families.find((f) => f.id === selected.id);
    showDetail(current || home.families[0]);
  }
  function focusResidentOrPlace(p) {
    outsideResidentMarker?.remove();
    outsideResidentMarker = null;
    showDetail(p);
    if (p.coords && validCoordinates(p.coords)) {
      if (!inStudyArea(p.coords)) {
        const element = document.createElement("button");
        element.className = "poi resident-marker outside-marker";
        element.textContent =
          p.name + " · " + t("luar area", "구역 밖", "outside area");
        element.onclick = () => showDetail(p);
        outsideResidentMarker = new maplibregl.Marker({ element })
          .setLngLat(p.coords)
          .addTo(map);
        toast(
          t(
            "Lokasi di luar area kampung; peta jalan ditampilkan.",
            "기존 동네 범위 밖입니다. 도로 지도에서 위치를 표시합니다.",
            "Outside the neighborhood extent; showing its location on the street map.",
          ),
        );
      }
      map.flyTo({ center: p.coords, zoom: 17.5, pitch: 55, duration: 1000 });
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
    const summary = document.createElement("p");
    summary.className = "resident-stats";
    summary.textContent = t(
      `${stats.families} keluarga · ${stats.members} warga · ${stats.located} koordinat`,
      `${stats.families}가구 · ${stats.members}명 · 좌표 ${stats.located}가구`,
      `${stats.families} families · ${stats.members} residents · ${stats.located} reference points`,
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
      for (const p of residents.filter((p) =>
        [p.name, p.address].join(" ").toLowerCase().includes(query),
      )) {
        const button = document.createElement("button");
        button.className = "resident-row";
        const title = document.createElement("b");
        title.textContent = p.name;
        const count = document.createElement("span");
        count.className = "member-count";
        count.textContent = `${p.members} ${t("orang", "명", "people")}`;
        const address = document.createElement("small");
        address.textContent = p.address;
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
      try {
        const records = normalizeResidents(
          JSON.parse(await e.target.files[0].text()),
        );
        localStorage.setItem("kaf-residents", JSON.stringify(records));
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
    interiorObserver;
  function openInterior() {
    $("#interior-dialog").showModal();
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
      interiorCamera.position.set(25, 27, 31);
      interiorRenderer = new THREE.WebGLRenderer({ antialias: true });
      interiorRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      container.appendChild(interiorRenderer.domElement);
      interiorControls = new OrbitControls(
        interiorCamera,
        interiorRenderer.domElement,
      );
      interiorControls.target.set(0, 1, 0);
      interiorControls.enableDamping = true;
      interiorControls.minDistance = 8;
      interiorControls.maxDistance = 70;
      interiorControls.maxPolarAngle = Math.PI / 2.05;
      interiorScene.add(new THREE.HemisphereLight(0xffffff, 0x6c7d55, 3));
      const light = new THREE.DirectionalLight(0xffefd4, 3);
      light.position.set(10, 30, 20);
      interiorScene.add(light);
      box(interiorScene, 24, 0.5, 28, 0, -0.25, 0, "#c8c1a9");
      box(interiorScene, 24, 5, 0.5, 0, 2.5, -14, "#ebe6d6");
      box(interiorScene, 0.5, 5, 28, -12, 2.5, 0, "#ebe6d6");
      box(interiorScene, 24, 0.4, 0.6, 0, 4, -13.6, "#155e54");
      box(interiorScene, 2.8, 3.7, 0.3, 0, 1.85, -13.6, "#0a5c50");
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 7; col++) {
          box(
            interiorScene,
            2.1,
            0.05,
            2.9,
            -8.4 + col * 2.8,
            0.04,
            -9 + row * 3.6,
            "#3e8170",
          );
          box(
            interiorScene,
            1.8,
            0.02,
            0.12,
            -8.4 + col * 2.8,
            0.08,
            -10.1 + row * 3.6,
            "#d3b86a",
          );
        }
      box(interiorScene, 0.3, 3.5, 9, 7.9, 1.75, 9.5, "#d2d6c7");
      box(interiorScene, 4, 0.1, 9, 10, 0.08, 9.5, "#b7d2d0");
      for (let i = 0; i < 3; i++) {
        const basin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.5, 0.3, 20),
          new THREE.MeshStandardMaterial({ color: "#f4f2e5" }),
        );
        basin.position.set(10, 1.3, 6 + i * 2.5);
        interiorScene.add(basin);
      }
      box(interiorScene, 5, 0.1, 3, 0, 0.1, 15.5, "#ccbd92");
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
      x.type === "mosque" ? 0 : x.type === "resident" ? 1 : 2;
    const ordered = [...markers].sort((a, b) => rank(a) - rank(b));
    for (const entry of ordered) {
      const el = entry.marker.getElement();
      const type = entry.type === "resident" ? "warga" : entry.type;
      if (!visibility[type]) {
        el.style.display = "none";
        continue;
      }
      const p = map.project(entry.marker.getLngLat());
      const width = Math.min(el.scrollWidth || 170, 240),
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
      el.style.display = overlaps ? "none" : "";
      if (!overlaps) occupied.push(rect);
    }
  }
  map.on("moveend", declutterMarkers);
  map.on("idle", declutterMarkers);

  async function loadBuildingSurveys() {
    try {
      const r = await fetch(
        `${import.meta.env.BASE_URL}data/building-surveys.geojson`,
        { signal: requests.signal },
      );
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
      const response = await fetch(
        `${import.meta.env.BASE_URL}data/building-outlines.geojson`,
        { signal: requests.signal },
      );
      if (!response.ok || destroyed) return;
      const data = await response.json();
      if (destroyed) return;
      officialOutlineCount = data.features.length;
      map.addSource("official-outlines", {
        type: "geojson",
        data,
        promoteId: "id",
        attribution: "국토교통부 · VWorld GIS건물통합정보 · CC BY",
      });
      map.addLayer(
        {
          id: "official-outlines",
          type: "fill",
          source: "official-outlines",
          paint: {
            "fill-color": "#638c8c",
            "fill-opacity": 0.35,
            "fill-outline-color": "#467878",
          },
        },
        "mosque-three",
      );
      bindOfficialInteraction("official-outlines");
    } catch (error) {
      if (!destroyed) console.warn("Official outlines unavailable", error);
    }
  }
  function bindOfficialInteraction(layer) {
    map.on("mousemove", layer, (event) => {
      const f = event.features[0];
      map.getCanvas().style.cursor = "pointer";
      $("#hover-label").textContent =
        `${f.properties.address} · ${f.properties.heightM > 0 ? f.properties.heightM + " m" : t("tinggi belum ada", "높이 미기재", "height missing")}`;
      $("#hover-label").style.cssText =
        `display:block;left:${event.point.x + 12}px;top:${event.point.y - 30}px`;
      if (layer === "official-volumes")
        map.setPaintProperty(layer, "fill-extrusion-color", [
          "case",
          ["==", ["get", "id"], String(f.properties.id)],
          "#d6b74b",
          "#8cae9d",
        ]);
    });
    map.on("mouseleave", layer, () => {
      map.getCanvas().style.cursor = "";
      $("#hover-label").style.display = "none";
      if (layer === "official-volumes")
        map.setPaintProperty(layer, "fill-extrusion-color", "#8cae9d");
    });
    map.on("click", layer, (event) => {
      if (placingResident) return;
      const f = event.features[0];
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
        name: f.properties.name || f.properties.address,
        address: f.properties.address,
        properties: {
          ...f.properties,
          official: true,
          height: f.properties.heightM,
        },
        coords: [event.lngLat.lng, event.lngLat.lat],
      });
    });
  }
  function updateSurveyUI() {
    if (buildingSurveys.length)
      $("#load-state").textContent = t(
        `${(buildingSurveys.length + officialOutlineCount).toLocaleString()} denah resmi · VWorld`,
        `공식 건물 외곽 ${(buildingSurveys.length + officialOutlineCount).toLocaleString()}개 · VWorld`,
        `${(buildingSurveys.length + officialOutlineCount).toLocaleString()} official outlines · VWorld`,
      );
    $("#demo-model-label").textContent = t(
      "Model ilustrasi (bukan ukuran asli)",
      "설명용 모형 보기 (실측 아님)",
      "Show illustrative models (not measured)",
    );
    $("#survey-data-button").textContent = t(
      "Data ukuran",
      "치수 근거 자료",
      "Measurement data",
    );
    $("#survey-model-status").textContent = t(
      `${buildingSurveys.length.toLocaleString()} volume GIS resmi · tanpa tinggi: denah saja`,
      `공식 GIS ${buildingSurveys.length.toLocaleString()}동 · 높이 미기재는 평면`,
      `${buildingSurveys.length.toLocaleString()} official GIS volumes · missing heights shown flat`,
    );
  }
  function updateSurveyModels() {
    if (map.getLayer("mosque-three") && buildingSurveys.length) {
      const data = {
        type: "FeatureCollection",
        features: buildingSurveys.map((r) => ({
          type: "Feature",
          geometry: r.geometry,
          properties: {
            id: r.id,
            address: r.address,
            name: r.name,
            heightM: r.heightM,
          },
        })),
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
              "fill-extrusion-color": "#8cae9d",
              "fill-extrusion-height": ["get", "heightM"],
              "fill-extrusion-opacity": 0.95,
            },
          },
          "mosque-three",
        );
        bindOfficialInteraction("official-volumes");
      }
      if (map.getLayer("buildings-3d"))
        map.setLayoutProperty("buildings-3d", "visibility", "none");
    }
    if (mosqueSurveyGroup) {
      for (const mesh of [...mosqueSurveyGroup.children]) {
        mosqueSurveyGroup.remove(mesh);
        mesh.geometry?.dispose();
        mesh.material?.dispose();
      }
      const survey = buildingSurveys.find((r) => r.role === "mosque");
      if (survey)
        mosqueSurveyGroup.add(createSurveyMesh(survey, CENTER, "#c7b16b"));
    }
    updateSurveyUI();
    if (selected.type === "mosque") showDetail(mosque);
  }
  $("#demo-models").onchange = (e) => {
    showDemoModels = e.target.checked;
    updateResidentModels();
    updateSurveyModels();
  };
  $("#survey-data-button").onclick = () => {
    openInfo(
      "<h2>" +
        t(
          "Data geometri bangunan",
          "건물 치수 근거 자료",
          "Building measurement evidence",
        ) +
        "</h2><p>" +
        t(
          "Tidak ada denah luar dan tinggi yang diasumsikan. Impor GeoJSON WGS84 dengan sumber denah dan tinggi, lalu model volume dibuat dari poligon. Fasad dan interior memerlukan data tersendiri.",
          "외곽 형태와 높이를 임의로 만들지 않습니다. 출처가 명시된 WGS84 GeoJSON을 가져오면 다각형을 실제 높이만큼 돌출합니다. 창문·외관 세부·내부는 별도 자료가 필요합니다.",
          "No invented footprints or heights. Import WGS84 GeoJSON with evidence for both outline and height to extrude a building volume. Facades and interiors require separate data.",
        ) +
        "</p><p>" +
        t(
          "Sumber: GIS bangunan Kementerian Pertanahan Korea, VWorld (2026-10-09, CC BY). Tinggi 0 tidak diperkirakan. Fasad dan interior belum diukur.",
          "국토교통부 브이월드 GIS건물통합정보(2026-10-09, CC BY)를 반영했습니다. 높이 0은 추정하지 않습니다. 입면과 내부는 실측되지 않았습니다.",
          "Source: Korean Ministry of Land, VWorld GIS buildings (2026-10-09, CC BY). Zero heights are not estimated. Facades and interiors remain unmeasured.",
        ) +
        '</p><input id="survey-file" type="file" accept=".json,.geojson,application/json"><p id="survey-error" role="status"></p>',
    );
    $("#survey-file").onchange = async (e) => {
      try {
        const file = e.target.files[0];
        if (file.size > 20 * 1024 * 1024)
          throw Error("Extract the neighborhood subset first (maximum 20 MB).");
        const raw = JSON.parse(await file.text());
        if (destroyed) return;
        const records = normalizeBuildingSurveys(raw);
        localStorage.setItem("kaf-building-surveys", JSON.stringify(raw));
        const merged = new Map(buildingSurveys.map(record => [record.id, record]));
        records.forEach(record => merged.set(record.id, record));
        buildingSurveys = [...merged.values()];
        updateResidentModels();
        updateSurveyModels();
        $("#info-dialog").close();
        showDetail(selected);
      } catch (err) {
        if (!destroyed) $("#survey-error").textContent = err.message;
      }
    };
  };
  updateSurveyUI();
  return () => {
    destroyed = true;
    requests.abort();
    eventCleanup.abort();
    clearInterval(clockInterval);
    clearInterval(weatherInterval);
    clearTimeout(toastTimer);
    cancelAnimationFrame(interiorFrame);
    interiorObserver?.disconnect();
    interiorControls?.dispose();
    for (const entry of markers) entry.marker.remove();
    placementPreview?.remove();
    outsideResidentMarker?.remove();
    for (const scene of [mosqueLayer.scene, interiorScene])
      scene?.traverse((object) => {
        object.geometry?.dispose();
        const materials = object.material ? [object.material].flat() : [];
        for (const material of materials) material.dispose();
      });
    interiorRenderer?.dispose();
    mosqueLayer.renderer?.dispose();
    root.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    interiorRenderer?.domElement.remove();
    map.remove();
  };
}
