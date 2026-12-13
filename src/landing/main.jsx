import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import Landing from "./Landing.jsx";
import Setup from "./Setup.jsx";
import "./landing.css";

// The supplied Chotu front-end: landing page at the root, shop Setup flow at
// #/setup (same-page hash routing, exactly like the original /setup route).
function Root() {
  const [route, setRoute] = useState(() => (window.location.hash.startsWith("#/setup") ? "setup" : "landing"));
  useEffect(() => {
    const onHash = () => {
      setRoute(window.location.hash.startsWith("#/setup") ? "setup" : "landing");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route === "setup" ? <Setup /> : <Landing />;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
