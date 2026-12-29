export {
  getPermission,
  requestPermission,
  open,
  takePhoto,
  close,
  type Permission,
  type Facing,
  type Photo,
} from "./src/camera.lucent";
export { CameraPreview } from "lucent:views/lucent-camera/camera";
import { cameraLifecycle } from "./src/lifecycle";
import { open, close, takePhoto } from "./src/camera.lucent";
export const createCameraController = () => cameraLifecycle({ open, close, takePhoto });
