import './style.css';
import { useArea, type AreaData } from './model/area';
import type { RealLandData } from './model/landObjects';
import type { RealHarbourData } from './model/realHarbour';
import { builtInBoat, useBoat } from './model/boat';
import { startAreaId } from './app/areaStore';
import { layoutModeFor } from './ui/layoutMode';
import { startBoatId, storedBoats } from './app/boatStore';
import { startOwnWindow } from './app/ownWindow';

// The boat and the area are put in place before the app's modules are loaded (PHASE8_SPEC 16.3,
// PHASE_REAL_AREA_SPEC 4.2): several of them read the boat when they load. The real area's file
// and its land objects' and piers' files are chunks of their own, loaded only there. Nothing else is imported here.
startOwnWindow(import.meta.env.PROD ? `${import.meta.env.BASE_URL}sw.js` : null);

const host = document.getElementById('app');
const areaId = startAreaId(
  window.location.search,
  layoutModeFor(window.innerWidth, window.innerHeight) === 'stacked',
);
const id = startBoatId(window.location.search);
const builtIn = builtInBoat(id);
const profile = builtIn ? undefined : storedBoats().find((p) => p.id === id);
if (builtIn) useBoat(builtIn.id, builtIn.name, builtIn.data);
else if (profile) useBoat(profile.id, profile.name, profile.boat);
void (
  areaId === 'trogir'
    ? Promise.all([
        import('../content/areas/trogir.json'),
        import('../content/areas/trogir-land.json'),
        import('../content/areas/trogir-harbour.json'),
      ]).then(([file, land, harbour]) => {
        const data = file.default as unknown as AreaData;
        if (data.real) {
          data.real.land = land.default as unknown as RealLandData;
          data.real.harbour = harbour.default as unknown as RealHarbourData;
        }
        useArea(data);
      })
    : Promise.resolve()
)
  .then(() => import('./app/app'))
  .then(({ startApp }) => {
    if (host) startApp(host, { missingBoat: !builtIn && !profile ? id : null });
    // The first 3D frame is drawn before the browser paints again, so nothing flashes between.
    document.getElementById('first-paint')?.remove();
  })
  .catch((error: unknown) => {
    console.error(error);
    if (host) host.textContent = 'The app could not load. Please reload the page.';
  });
