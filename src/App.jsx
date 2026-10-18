import { useEffect, useRef } from "react";
import Sidebar from "./components/Sidebar.jsx";
import Header from "./components/Header.jsx";
import Footer from "./components/Footer.jsx";
import MapViewport from "./components/MapViewport.jsx";
import Dialogs from "./components/Dialogs.jsx";
import { mountKampungMap } from "./map/mountKampungMap.js";

/** React owns the application shell; the WebGL controller owns map interactions. */
export default function App() {
  const appRef = useRef(null);
  useEffect(() => mountKampungMap(appRef.current), []);
  return (
    <div ref={appRef} className="application">
      <div id="app">
        <Sidebar />
        <main>
          <Header />
          <MapViewport />
          <Footer />
        </main>
      </div>
      <Dialogs />
    </div>
  );
}
