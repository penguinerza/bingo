import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Switch, Route } from "wouter";
import "./main.css";
import { LangProvider } from "./i18n";
import { Home } from "./pages/Home";
import { Host } from "./pages/Host";
import { Session } from "./pages/Session";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LangProvider>
      <Switch>
        <Route path="/host/:code" component={Host} />
        <Route path="/session/:code" component={Session} />
        <Route path="/" component={Home} />
      </Switch>
    </LangProvider>
  </StrictMode>
);
