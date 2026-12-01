import { useSyncExternalStore } from "react";
import { getToken, isAuthenticated, subscribeSession } from "./utils/authStorage.js";
import AppRouter from "./routes/AppRouter.jsx";

const sessionKey = () => isAuthenticated() ? getToken() : "guest";

function App() {
  const session = useSyncExternalStore(subscribeSession, sessionKey);
  return <AppRouter key={session} />;
}

export default App;
