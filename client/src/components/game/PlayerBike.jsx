import { BikeEntity } from '../../utils/bike.jsx';

/**
 * PlayerBike (Compatibility Wrapper)
 * Directly delegates to the modular BikeEntity (bike.js, physics.js, audio.js, camera.js, effects.js).
 */
export default function PlayerBike(props) {
  return <BikeEntity {...props} />;
}
