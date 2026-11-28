import type { SceneManager } from './core/SceneManager';
import type { InputController } from './core/input/InputController';
import type { CursorOverlay } from './core/input/CursorOverlay';
import type { WebcamPreview } from './core/input/WebcamPreview';

/** Shared systems handed to every scene. */
export interface App {
  manager: SceneManager;
  input: InputController;
  cursor: CursorOverlay;
  cam: WebcamPreview;
}
