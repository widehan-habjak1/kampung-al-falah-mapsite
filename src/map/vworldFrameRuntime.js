/** Runs inside the same-origin SDK frame. Keep this function self-contained. */
export function vworldFrameRuntime(config, planOrbit) {
  let C;
  const send = (type, data = {}) =>
    parent.postMessage({ channel: "kaf-vworld", type, ...data }, config.origin);
  let renderCheck = null;
  let viewer,
    map,
    spots = [],
    buildings = [],
    selected = null,
    showOutlines = true;
  let visibility = { mosque: true, warga: true, facility: true, park: true };
  let routeEntities = [],
    outlineEntities = [];
  const nodes = new Map(),
    records = new Map();
  let lastLayout = 0;
  const overlays = document.getElementById("spots");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const colour = (value) => C.Color.fromCssColorString(value);
  const keyFor = (p) =>
    ["home", "resident"].includes(p.type)
      ? "warga"
      : ["mosque", "park"].includes(p.type)
        ? p.type
        : "facility";
  const chosen = (p) =>
    selected &&
    (["home", "resident"].includes(p.type) &&
    ["home", "resident"].includes(selected.type)
      ? p.buildingId && p.buildingId === selected.buildingId
      : p.id === selected.id && p.type === selected.type);
  const polygons = (f) =>
    f.geometry.type === "Polygon"
      ? [f.geometry.coordinates]
      : f.geometry.coordinates;
  function altitude(coords) {
    return (
      viewer.scene.globe.getHeight(C.Cartographic.fromDegrees(...coords)) || 0
    );
  }
  function toScreen(coords, height = 0) {
    return C.SceneTransforms.wgs84ToWindowCoordinates
      ? C.SceneTransforms.wgs84ToWindowCoordinates(
          viewer.scene,
          C.Cartesian3.fromDegrees(...coords, height),
        )
      : C.SceneTransforms.worldToWindowCoordinates(
          viewer.scene,
          C.Cartesian3.fromDegrees(...coords, height),
        );
  }
  function sparkle(el) {
    el.querySelector(".sparkles")?.remove();
    if (reduced) return;
    const burst = document.createElement("span");
    burst.className = "sparkles";
    el.append(burst);
    for (let i = 0; i < 9; i++) {
      const star = document.createElement("span");
      star.textContent = "✦";
      burst.append(star);
      const a = (i / 9) * Math.PI * 2,
        x = Math.cos(a) * (el.offsetWidth / 2 + 22),
        y = Math.sin(a) * 48;
      const animation = star.animate(
        [
          { transform: "translate(-50%,-50%) scale(.1)", opacity: 0 },
          {
            transform: `translate(calc(-50% + ${x * 0.6}px),calc(-50% + ${y * 0.6}px)) scale(1.1)`,
            opacity: 1,
            offset: 0.3,
          },
          {
            transform: `translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) scale(.1)`,
            opacity: 0,
          },
        ],
        {
          duration: 950,
          delay: (i % 3) * 40,
          fill: "both",
          easing: "ease-out",
        },
      );
      if (i === 8) animation.onfinish = () => burst.remove();
    }
  }
  function setSpots(next) {
    spots = next;
    for (const [id, node] of nodes)
      if (!spots.some((p) => String(p.id) === id)) {
        node.remove();
        nodes.delete(id);
      }
    for (const p of spots) {
      const id = String(p.id);
      let node = nodes.get(id);
      if (!node) {
        node = document.createElement("button");
        node.className = "spot";
        node.type = "button";
        const icon = document.createElement("i");
        icon.innerHTML = p.icon;
        const name = document.createElement("span");
        name.className = "name";
        node.append(icon, name);
        node.addEventListener("click", () => send("select", { id: p.id }));
        nodes.set(id, node);
        overlays.append(node);
      }
      node.dataset.kind = p.kind;
      node.querySelector(".name").textContent = p.label;
      node.setAttribute("aria-label", p.label);
    }
    drawOutlines();
    layout(true);
  }
  function spotHeight(p) {
    const f = records.get(p.surveyId);
    return (
      altitude(p.coords) +
      (f?.properties.renderHeightM || (p.type === "mosque" ? 5 : 4)) +
      3
    );
  }
  function layout(force = false) {
    if (!viewer || (!force && performance.now() - lastLayout < 80)) return;
    lastLayout = performance.now();
    const occupied = [],
      height = viewer.camera.positionCartographic.height;
    const compact = height > 850;
    for (const p of [...spots].sort(
      (a, b) =>
        (chosen(a)
          ? -10
          : a.type === "mosque"
            ? -2
            : keyFor(a) === "warga"
              ? -1
              : 0) -
        (chosen(b)
          ? -10
          : b.type === "mosque"
            ? -2
            : keyFor(b) === "warga"
              ? -1
              : 0),
    )) {
      const node = nodes.get(String(p.id)),
        point = toScreen(p.coords, spotHeight(p));
      const selectedSpot = Boolean(chosen(p));
      node.dataset.selected = String(selectedSpot);
      node.dataset.compact = String(!selectedSpot && compact);
      const w =
        !selectedSpot && compact
          ? 40
          : Math.min(280, node.querySelector(".name").scrollWidth + 57);
      const rect = point && {
        x: point.x - w / 2,
        y: point.y - 45,
        w: w + 8,
        h: 46,
      };
      const overlap =
        rect &&
        occupied.some(
          (r) =>
            rect.x < r.x + r.w &&
            rect.x + rect.w > r.x &&
            rect.y < r.y + r.h &&
            rect.y + rect.h > r.y,
        );
      const visible = Boolean(
        point &&
        visibility[keyFor(p)] &&
        point.x > 5 &&
        point.x < innerWidth - 5 &&
        point.y > 10 &&
        point.y < innerHeight - 38 &&
        (!overlap || selectedSpot),
      );
      node.dataset.visible = String(visible);
      node.tabIndex = visible ? 0 : -1;
      node.setAttribute("aria-hidden", String(!visible));
      node.style.zIndex = selectedSpot ? "100" : "2";
      if (point) {
        node.style.left = point.x + "px";
        node.style.top = point.y + "px";
      }
      if (visible) occupied.push(rect);
    }
  }
  function drawOutlines() {
    for (const e of outlineEntities) viewer.entities.remove(e);
    outlineEntities = [];
    if (!showOutlines) return;
    const outlined = new Set();
    for (const p of [...spots].sort(
      (a, b) => Number(Boolean(chosen(b))) - Number(Boolean(chosen(a))),
    )) {
      if (!visibility[keyFor(p)]) continue;
      const f = records.get(p.surveyId);
      if (!f || outlined.has(f.properties.id)) continue;
      outlined.add(f.properties.id);
      const selectedSpot = chosen(p),
        col = colour(
          selectedSpot ? "#ffe170" : f.properties.categoryColor || "#20e784",
        );
      const ground = altitude(p.coords) + 0.4,
        roof = ground + f.properties.renderHeightM;
      for (const rings of polygons(f)) {
        const ring = rings[0];
        for (const h of [ground, roof])
          outlineEntities.push(
            viewer.entities.add({
              polyline: {
                positions: C.Cartesian3.fromDegreesArrayHeights(
                  ring.flatMap((x) => [x[0], x[1], h]),
                ),
                width: selectedSpot ? 3 : 1.7,
                material: col,
                depthFailMaterial: selectedSpot ? col : undefined,
              },
            }),
          );
        for (const pos of ring.slice(0, -1))
          outlineEntities.push(
            viewer.entities.add({
              polyline: {
                positions: C.Cartesian3.fromDegreesArrayHeights([
                  pos[0],
                  pos[1],
                  ground,
                  pos[0],
                  pos[1],
                  roof,
                ]),
                width: selectedSpot ? 2.5 : 1.2,
                material: col,
                depthFailMaterial: selectedSpot ? col : undefined,
              },
            }),
          );
      }
    }
  }
  function indexBuildings(next) {
    buildings = next;
    records.clear();
    for (const f of buildings) records.set(f.properties.id, f);
    drawOutlines();
    layout(true);
    send("styled", { count: buildings.length });
  }
  function routes(next) {
    for (const e of routeEntities) viewer.entities.remove(e);
    routeEntities = [];
    for (const path of next)
      routeEntities.push(
        viewer.entities.add({
          polyline: {
            positions: C.Cartesian3.fromDegreesArray(path.flat()),
            clampToGround: true,
            width: 5,
            material: new C.PolylineGlowMaterialProperty({
              glowPower: 0.2,
              color: colour("#77fda9"),
            }),
            show: visibility.warga,
          },
        }),
      );
  }
  let orbitCleanup = null,
    focusGeneration = 0,
    returnCamera = null;
  function stopFocus() {
    focusGeneration++;
    orbitCleanup?.();
    orbitCleanup = null;
    if (viewer) {
      viewer.camera.cancelFlight();
      viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
      document.getElementById("vmap").dataset.cameraMotion = "idle";
    }
  }
  function focusSpot(place) {
    if (!place?.coords || !place.coords.every(Number.isFinite)) return;
    if (!returnCamera)
      returnCamera = {
        destination: C.Cartesian3.clone(viewer.camera.positionWC),
        direction: C.Cartesian3.clone(viewer.camera.directionWC),
        up: C.Cartesian3.clone(viewer.camera.upWC),
      };
    stopFocus();
    const generation = focusGeneration;
    const spot = spots.find((p) => chosen(p)) || place;
    const record = records.get(spot.surveyId);
    const height =
      record?.properties.renderHeightM || (place.type === "mosque" ? 5 : 12);
    const target = C.Cartesian3.fromDegrees(
      ...place.coords,
      altitude(place.coords) + height * 0.5,
    );
    const points = record
      ? polygons(record).flatMap((rings) =>
          rings[0].map((p) => C.Cartesian3.fromDegrees(p[0], p[1])),
        )
      : [];
    const radius = points.length
      ? C.BoundingSphere.fromPoints(points).radius
      : 12;
    const range = Math.max(90, Math.min(650, radius * 4 + height * 2));
    const screen = toScreen(
      place.coords,
      altitude(place.coords) + height * 0.5,
    );
    const currentHeading = C.Math.toDegrees(viewer.camera.heading);
    const orbit = reduced
      ? { flyBearing: currentHeading, orbitDelta: 0 }
      : planOrbit({
          bearing: currentHeading,
          screenX:
            screen && viewer.canvas.clientWidth > 0
              ? screen.x / viewer.canvas.clientWidth
              : 0.5,
        });
    const heading = C.Math.toRadians(orbit.flyBearing);
    const pitch = -C.Math.toRadians(45);
    const element = document.getElementById("vmap");
    element.dataset.cameraMotion = "focusing";
    viewer.camera.flyToBoundingSphere(new C.BoundingSphere(target, 1), {
      offset: new C.HeadingPitchRange(heading, pitch, range),
      duration: reduced ? 0 : 1.4,
      easingFunction: C.EasingFunction.CUBIC_IN_OUT,
      complete: () => {
        if (generation !== focusGeneration) return;
        if (reduced) {
          element.dataset.cameraMotion = "idle";
          return;
        }
        const started = performance.now();
        element.dataset.cameraMotion = "orbiting";
        orbitCleanup = viewer.scene.preRender.addEventListener(() => {
          if (generation !== focusGeneration) return;
          const progress = Math.min(1, (performance.now() - started) / 6000);
          // Smooth acceleration and deceleration, with the spot fixed at the centre.
          const eased = progress * progress * (3 - 2 * progress);
          viewer.camera.lookAt(
            target,
            new C.HeadingPitchRange(
              heading + C.Math.toRadians(orbit.orbitDelta) * eased,
              pitch,
              range,
            ),
          );
          if (progress >= 1) {
            orbitCleanup?.();
            orbitCleanup = null;
            viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
            element.dataset.cameraMotion = "idle";
          }
        });
      },
    });
  }
  function exitSpot() {
    stopFocus();
    const previous = returnCamera;
    returnCamera = null;
    if (!previous) return;
    document.getElementById("vmap").dataset.cameraMotion = "returning";
    const generation = focusGeneration;
    viewer.camera.flyTo({
      destination: previous.destination,
      orientation: { direction: previous.direction, up: previous.up },
      duration: reduced ? 0 : 1.1,
      easingFunction: C.EasingFunction.CUBIC_IN_OUT,
      complete: () => {
        if (generation === focusGeneration)
          document.getElementById("vmap").dataset.cameraMotion = "idle";
      },
    });
  }
  function move(view) {
    stopFocus();
    const center = view.center || config.center;
    const range = Math.max(
      55,
      Math.min(15000, 500 * 2 ** (17 - (view.zoom || 17))),
    );
    const target = C.Cartesian3.fromDegrees(...center, altitude(center));
    viewer.camera.flyToBoundingSphere(new C.BoundingSphere(target, 1), {
      offset: new C.HeadingPitchRange(
        C.Math.toRadians(view.bearing ?? -25),
        -C.Math.toRadians(view.pitch ?? 55),
        range,
      ),
      duration: reduced ? 0 : (view.duration ?? 1000) / 1000,
    });
  }
  function receive(event) {
    if (
      event.source !== parent ||
      event.origin !== config.origin ||
      event.data?.channel !== "kaf-vworld"
    )
      return;
    const m = event.data;
    if (!viewer) return;
    if (m.type === "spots") setSpots(m.spots);
    if (m.type === "buildings") indexBuildings(m.features);
    if (m.type === "routes") routes(m.paths);
    if (m.type === "move") move(m.view);
    if (m.type === "zoom") {
      const focus = viewer.camera.pickEllipsoid(
        new C.Cartesian2(innerWidth / 2, innerHeight / 2),
        viewer.scene.globe.ellipsoid,
      );
      const pos = focus
        ? C.Cartographic.fromCartesian(focus)
        : viewer.camera.positionCartographic;
      move({
        center: [
          C.Math.toDegrees(pos.longitude),
          C.Math.toDegrees(pos.latitude),
        ],
        zoom:
          17 -
          Math.log2(
            Math.max(60, viewer.camera.positionCartographic.height) / 500,
          ) +
          m.delta * 0.75,
        bearing: C.Math.toDegrees(viewer.camera.heading),
        pitch: -C.Math.toDegrees(viewer.camera.pitch),
        duration: 600,
      });
    }
    if (m.type === "north") {
      stopFocus();
      viewer.camera.flyTo({
        destination: viewer.camera.position,
        orientation: { heading: 0, pitch: viewer.camera.pitch, roll: 0 },
        duration: 0.7,
      });
    }
    if (m.type === "select") {
      if (!m.place && selected) exitSpot();
      selected = m.place;
      if (!selected)
        for (const node of nodes.values())
          node.querySelector(".sparkles")?.remove();
      drawOutlines();
      layout(true);
      if (m.sparkle)
        for (const p of spots) if (chosen(p)) sparkle(nodes.get(String(p.id)));
      if (m.focus) focusSpot(selected);
    }
    if (m.type === "visibility") {
      visibility = m.visibility;
      drawOutlines();
      layout(true);
      for (const e of routeEntities) e.polyline.show = visibility.warga;
    }
    if (m.type === "theme") {
      showOutlines = m.themed;
      drawOutlines();
    }
    if (m.type === "render-check") {
      renderCheck = { request: m.request, frames: 0 };
      viewer.scene.requestRender();
    }
    if (m.type === "active") {
      if (!m.active) {
        stopFocus();
        returnCamera = null;
      }
      viewer.useDefaultRenderLoop = m.active;
      if (m.active) viewer.scene.requestRender();
    }
  }
  window.addEventListener("message", receive);
  try {
    map = new window.vw.Map();
    window.vw.ws3dInitCallBack = () => {
      try {
        C = window.Cesium;
        viewer = window.viewer || window.ws3d?.viewer;
        if (!viewer) throw Error("viewer-unavailable");
        map.getLayerElement("facility_build").show();
        viewer.scene.screenSpaceCameraController.tiltEventTypes = [
          C.CameraEventType.RIGHT_DRAG,
        ];
        viewer.scene.screenSpaceCameraController.zoomEventTypes = [
          C.CameraEventType.WHEEL,
          C.CameraEventType.PINCH,
        ];
        viewer.scene.postRender.addEventListener(() => {
          layout();
          if (
            renderCheck &&
            viewer.scene.globe.tilesLoaded &&
            ++renderCheck.frames >= 2
          ) {
            send("rendered", { request: renderCheck.request });
            renderCheck = null;
          }
        });
        for (const type of ["pointerdown", "wheel", "touchstart", "keydown"])
          document.addEventListener(
            type,
            (event) => {
              if (event.key === "Escape" && selected) {
                send("close-spot");
                return;
              }
              if (event.target.closest?.("#spots")) return;
              stopFocus();
            },
            { capture: true, passive: true },
          );
        const handler = new C.ScreenSpaceEventHandler(viewer.canvas);
        handler.setInputAction((event) => {
          const pick = viewer.scene.pick(event.position);
          const id =
            typeof pick?.id === "string" && pick.id.startsWith("kaf-building:")
              ? pick.id.slice(13)
              : null;
          let coords = null;
          if (viewer.scene.pickPositionSupported) {
            const world = viewer.scene.pickPosition(event.position);
            if (world) {
              const c = C.Cartographic.fromCartesian(world);
              coords = [
                C.Math.toDegrees(c.longitude),
                C.Math.toDegrees(c.latitude),
              ];
            }
          }
          if (id || coords) send("building-click", { id, coords });
        }, C.ScreenSpaceEventType.LEFT_CLICK);
        send("ready");
        move({ center: config.center, zoom: 17, pitch: 55 });
      } catch (e) {
        send("error");
      }
    };
    const position = new window.vw.CameraPosition(
      new window.vw.CoordZ(...config.center, 650),
      new window.vw.Direction(0, -55, 0),
    );
    map.setOption({
      mapId: "vmap",
      initPosition: position,
      logo: true,
      navigation: false,
    });
    map.setMapId("vmap");
    map.setInitPosition(position);
    map.setLogoVisible(true);
    map.setNavigationZoomVisible(false);
    map.start();
  } catch (e) {
    send("error");
  }
}
