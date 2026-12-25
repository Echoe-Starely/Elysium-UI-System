export type ElysiumThemeMode = 'light' | 'dark' | 'system';
export type ElysiumVariables = Record<`--${string}`, string>;
export interface ElysiumThemeConfiguration { mode:ElysiumThemeMode; variables:ElysiumVariables; light:ElysiumVariables; dark:ElysiumVariables; required:string[]; }
export interface ElysiumThemeBinding { readonly mode:ElysiumThemeMode; readonly resolvedTheme:'light'|'dark'; setMode(mode:ElysiumThemeMode):void; update(configuration:Omit<ElysiumThemeConfiguration,'mode'>):void; dispose():void; }
export interface ElysiumStyleBinding { update(properties:Record<string,string>):void; dispose():void; }
export interface ElysiumInteractionPolicy {contextMenu:boolean;selection:'native'|'editable-only';editableSelector:string;}
export declare function bindInteractionPolicy(scope:HTMLElement,configuration:ElysiumInteractionPolicy):{dispose():void};
export interface ElysiumGlassEdge {innerShadow:string;outerShadow:string;maskImage:string;opacity:number;}
export interface ElysiumGlassConfiguration {surface:Record<string,string>;lens:Record<string,string>;fallback:{surface:Record<string,string>;lens:Record<string,string>};lighting:{idleX:number;idleY:number};press:{scale:number;timing:ElysiumMotionConfiguration['timing'];reducedMotion:ElysiumMotionConfiguration['reducedMotion']};edge?:ElysiumGlassEdge;}
export interface ElysiumGlassBinding {readonly mode:'glass'|'opaque';update(configuration:ElysiumGlassConfiguration):void;dispose():void;}
export declare function bindGlassMaterial(elements:{root:HTMLElement;surface:HTMLElement;lens:HTMLElement;light:HTMLElement;edge?:{inner:HTMLElement;outer:HTMLElement}},configuration:ElysiumGlassConfiguration):ElysiumGlassBinding;
export declare function bindTheme(scope:HTMLElement,configuration:ElysiumThemeConfiguration):ElysiumThemeBinding;
export declare function bindStyles(scope:HTMLElement,properties:Record<string,string>):ElysiumStyleBinding;
export declare function setTheme(mode:ElysiumThemeMode,scope:HTMLElement):void;
export declare function setDensity(name:string,scope:HTMLElement):void;
export interface ElysiumMotionConfiguration {keyframes:Keyframe[];timing:KeyframeAnimationOptions & Required<Pick<KeyframeAnimationOptions,'duration'|'delay'|'easing'|'iterations'|'direction'|'fill'>>;reducedMotion:'system'|'reduce'|'allow';}
export interface ElysiumMotionHandle {readonly animation:Animation;readonly finished:Promise<boolean>;cancel():void;dispose():void;}
export declare function animateElement(target:HTMLElement,configuration:ElysiumMotionConfiguration):ElysiumMotionHandle;
export interface ElysiumMotionController {play(key:string,target:HTMLElement,configuration:ElysiumMotionConfiguration):ElysiumMotionHandle;retarget(key:string,target:HTMLElement,configuration:ElysiumMotionConfiguration):ElysiumMotionHandle;cancel(key:string):void;cancelAll():void;dispose():void;}
export declare function createMotionController(scope:HTMLElement):ElysiumMotionController;
export interface ElysiumChangeDetail {value:string;previousValue:string;source:'pointer'|'keyboard'|'programmatic';}
export interface ElysiumSegmentedElement extends HTMLElement {value:string;select(value:string,options?:{emit?:boolean;source?:ElysiumChangeDetail['source']}):void;}
export interface ElysiumFloatingElement extends HTMLElement {expanded:boolean;expand():void;collapse(options?:{restoreFocus?:boolean}):void;}
export interface ElysiumDialogElement extends HTMLElement {show():void;close(returnValue?:string):void;}
export declare function defineElysiumElements(registry?:CustomElementRegistry):string[];
declare global {
  interface HTMLElementTagNameMap {'eu-segmented':ElysiumSegmentedElement;'eu-floating-control':ElysiumFloatingElement;'eu-dialog':ElysiumDialogElement;}
  interface HTMLElementEventMap {'eu-change':CustomEvent<ElysiumChangeDetail>;'eu-toggle':CustomEvent<{expanded:boolean}>;'eu-close':CustomEvent<{returnValue:string}>;}
}

export interface ElysiumSelectOption {value:string;label:string;disabled:boolean;}
export interface ElysiumSelectConfiguration {omitSelected?:boolean;}
export interface ElysiumSelectConfiguration {label:string;value:string;editable:boolean;disabled:boolean;options:ElysiumSelectOption[];geometry:{gap:number;inset:number;maxHeight:number;measureListbox?:boolean};typeaheadMilliseconds:number;}
export interface ElysiumSelectElements {root:HTMLElement;control:HTMLElement;trigger:HTMLInputElement|HTMLButtonElement;popup:HTMLElement;listbox:HTMLElement;toggle?:HTMLButtonElement;}
export interface ElysiumSelectBinding {readonly expanded:boolean;open():void;close(restoreFocus?:boolean):void;update(configuration:ElysiumSelectConfiguration):void;dispose():void;}
export declare function bindSelect(elements:ElysiumSelectElements,configuration:ElysiumSelectConfiguration):ElysiumSelectBinding;

export interface ElysiumSelectToggleDetail {expanded:boolean;waitUntil?:(completion:Promise<unknown>)=>void;}
declare global {interface HTMLElementEventMap {"eu-select-toggle":CustomEvent<ElysiumSelectToggleDetail>;}}
export interface ElysiumSelectLayoutDetail {height:number;placement:'top'|'bottom';}
declare global {interface HTMLElementEventMap {"eu-select-layout":CustomEvent<ElysiumSelectLayoutDetail>;}}
declare global {interface HTMLElementEventMap {'eu-select-closed':CustomEvent<Record<string,never>>;}}

export interface ElysiumTabItem {value:string;tab:HTMLButtonElement;panel:HTMLElement;disabled:boolean;}
export interface ElysiumTabsConfiguration {items:ElysiumTabItem[];value:string;label:string;orientation:'horizontal'|'vertical';activation:'automatic'|'manual';direction:'ltr'|'rtl';}
export interface ElysiumTabsBinding {readonly value:string;select(value:string):void;update(configuration:ElysiumTabsConfiguration):void;dispose():void;}
export declare function bindTabs(elements:{root:HTMLElement;tablist:HTMLElement},configuration:ElysiumTabsConfiguration):ElysiumTabsBinding;
export type ElysiumActionResult<T> = {status:'success';value:T}|{status:'error';error:unknown}|{status:'cancelled'|'ignored'};
export type ElysiumActionState<T> = {state:'pending'|'cancelled'}|{state:'success';value:T}|{state:'error';error:unknown};
export interface ElysiumAsyncActionConfiguration<T> {action:(signal:AbortSignal)=>T|PromiseLike<T>;disabled:boolean;}
export interface ElysiumAsyncActionBinding<T> {readonly state:'idle'|'pending'|'success'|'error'|'cancelled';run():Promise<ElysiumActionResult<T>>;cancel():void;update(configuration:ElysiumAsyncActionConfiguration<T>):void;dispose():void;}
export declare function bindAsyncAction<T>(button:HTMLButtonElement,configuration:ElysiumAsyncActionConfiguration<T>):ElysiumAsyncActionBinding<T>;
export interface ElysiumNoticeConfiguration {duration:number;enter:ElysiumMotionConfiguration;exit:ElysiumMotionConfiguration;}
export declare function bindNotice(elements:{root:HTMLElement;content:HTMLElement;dismiss:HTMLButtonElement},configuration:ElysiumNoticeConfiguration):{show():void;dismiss():void;update(configuration:ElysiumNoticeConfiguration):void;dispose():void};
export interface ElysiumSelectionIndicatorConfiguration {target:HTMLElement|null;timing:ElysiumMotionConfiguration['timing'];reducedMotion:ElysiumMotionConfiguration['reducedMotion'];}
export declare function bindSelectionIndicator(elements:{root:HTMLElement;indicator:HTMLElement},configuration:ElysiumSelectionIndicatorConfiguration):{update(configuration:ElysiumSelectionIndicatorConfiguration):void;refresh():void;dispose():void;};
export declare function bindSelectTransition(elements:{root:HTMLElement;control:HTMLElement;popup:HTMLElement;listbox:HTMLElement},configuration:{expandTiming:ElysiumMotionConfiguration['timing'];collapseTiming:ElysiumMotionConfiguration['timing'];reducedMotion:ElysiumMotionConfiguration['reducedMotion'];animateControlEdge?:boolean;collapseTailOpacity?:number;collapseTailTarget?:HTMLElement;collapseTailHeight?:number}):{dispose():void};
export interface ElysiumDisplacementGeometry {width:number;height:number;cornerRadius:number;edgeWidth:number;strength:number;}
export declare function createGlassDisplacementMap(configuration:ElysiumDisplacementGeometry):{width:number;height:number;data:Uint8ClampedArray};
export interface ElysiumLiquidDisplacementGeometry extends ElysiumDisplacementGeometry {interiorStrength:number;waves:number;}
export declare function createLiquidGlassDisplacementMap(configuration:ElysiumLiquidDisplacementGeometry):{width:number;height:number;data:Uint8ClampedArray};
export declare function createLiquidGlassDisplacementMapURL(configuration:ElysiumLiquidDisplacementGeometry):string;
export interface ElysiumRefractionConfiguration {mapURL:string;scale:number;xChannel:'R'|'G'|'B'|'A';yChannel:'R'|'G'|'B'|'A';enabled:boolean;}
export declare function bindGlassRefraction(elements:{root:HTMLElement;filter:SVGFilterElement;map:SVGFEImageElement;displacement:SVGFEDisplacementMapElement},configuration:ElysiumRefractionConfiguration):{readonly enabled:boolean;update(configuration:ElysiumRefractionConfiguration):void;dispose():void;};
declare global {interface HTMLElementEventMap {'eu-tab-change':CustomEvent<ElysiumChangeDetail>;'eu-action-state':CustomEvent<ElysiumActionState<unknown>>;}}
