// The web player: the preview app built once for the browser (Vi Studio on the web).
// It runs whatever Studio last compiled; see Player.tsx.
import { registerRootComponent } from 'expo';
import Player from './Player';

registerRootComponent(Player);
