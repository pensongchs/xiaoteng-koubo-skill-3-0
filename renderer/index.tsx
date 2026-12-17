import React from 'react';
import {Composition, getInputProps, registerRoot} from 'remotion';
import {createEditorialRenderer, EditorialPlan, layoutFor} from '../templates/renderer/EditorialRenderer';

const Root: React.FC = () => {
  const {plan, assetBase, sourceFrameBase, hasMatte} = getInputProps<{plan: EditorialPlan; assetBase: string; sourceFrameBase: string; hasMatte?: boolean}>();
  const renderer = React.useMemo(() => createEditorialRenderer(plan, assetBase, sourceFrameBase, hasMatte ?? true), [plan, assetBase, sourceFrameBase, hasMatte]);
  const common = {durationInFrames: Math.ceil(plan.meta.duration * plan.meta.fps), fps: plan.meta.fps, width: layoutFor(plan.meta.aspect).W, height: layoutFor(plan.meta.aspect).H};
  return <><Composition id="Editorial" component={renderer.Video} {...common}/><Composition id="EditorialSafe" component={renderer.SafeVideo} {...common}/></>;
};
registerRoot(Root);
