import { registerRoot, Composition } from 'remotion'
import { Film } from './Film.jsx'

const plan = ({ props }) => ({ durationInFrames: Math.max(1, props.props?.frames ?? 1) })
registerRoot(() => (
  <Composition id="film" component={Film} calculateMetadata={plan} fps={60} width={1920} height={1080} durationInFrames={1} defaultProps={{}} />
))
