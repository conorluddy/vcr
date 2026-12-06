import { useRoute } from "./routing/useRoute";
import { BriefScreen } from "./screens/brief/BriefScreen";
import { CategorySettingsScreen } from "./screens/categories/CategorySettingsScreen";
import { ContactSheetScreen } from "./screens/contactSheet/ContactSheetScreen";
import { ExportScreen } from "./screens/export/ExportScreen";
import { RoundHistoryScreen } from "./screens/history/RoundHistoryScreen";
import { HomeScreen } from "./screens/home/HomeScreen";
import { InspectScreen } from "./screens/inspect/InspectScreen";
import { MarkedDetailsScreen } from "./screens/markedDetails/MarkedDetailsScreen";
import { NewRoundScreen } from "./screens/newRound/NewRoundScreen";
import { PlaceholderScreen } from "./screens/PlaceholderScreen";
import { StudioServicesProvider } from "./services/StudioServices";
import { ScreenFrame } from "./shell/ScreenFrame";
import { ThemeProvider } from "./theme/ThemeContext";

// === PUBLIC API ===

/** The studio: theme, storage and generation for every screen, then the screen the address names. */
export function App() {
  return (
    <ThemeProvider>
      <StudioServicesProvider>
        <CurrentScreen />
      </StudioServicesProvider>
    </ThemeProvider>
  );
}

// === PRIVATE HELPERS ===

function CurrentScreen() {
  const { route, navigate } = useRoute();
  switch (route.name) {
    case "home":
      return <HomeScreen route={route} navigate={navigate} />;
    case "brief":
      return <BriefScreen route={route} navigate={navigate} />;
    case "sheet":
      return <ContactSheetScreen route={route} navigate={navigate} />;
    case "inspect":
      return <InspectScreen route={route} navigate={navigate} />;
    case "categories":
      return <CategorySettingsScreen route={route} navigate={navigate} />;
    case "marked":
      return <MarkedDetailsScreen route={route} navigate={navigate} />;
    case "history":
      return <RoundHistoryScreen route={route} navigate={navigate} />;
    case "newRound":
      return <NewRoundScreen route={route} navigate={navigate} />;
    case "export":
      return <ExportScreen route={route} navigate={navigate} />;
    case "notFound":
      return (
        <ScreenFrame title="Not found" navigate={navigate}>
          <PlaceholderScreen canvasScreen={`Nothing at ${route.path}`} prdSection="§1" />
        </ScreenFrame>
      );
  }
}
