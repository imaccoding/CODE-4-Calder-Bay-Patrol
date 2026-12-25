// Values the whole scene shares (light, weather, time) live in one buffer that is sent once a picture, not once per object
import { uniform as own, renderGroup, materialEnvIntensity } from 'three/tsl';
export const uniform = (...a) => own(...a).setGroup(renderGroup);
materialEnvIntensity.setGroup(renderGroup); /* no material here brings its own surroundings, so the gain is the same for all */
