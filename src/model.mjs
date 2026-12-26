import { randomUUID } from "node:crypto";
import { demoBoardDataUrl } from "./demo.mjs";

export const SCHEMA_VERSION=1;
export const TYPES=["resistor","capacitor","diode","LED","transistor","regulator","op-amp","logic IC","connector","sensor","other"];
export const MAX_IMAGE_BYTES=12*1024*1024;
export const MAX_IMAGE_PIXELS=20_000_000;
export const MAX_PROJECT_BYTES=20*1024*1024;
const text=value=>String(value??"").trim();
const number=value=>(typeof value==="number"||(typeof value==="string"&&value.trim()))?Number(value):NaN;
export function createProject({name="Untitled board",image=null,createdAt=new Date().toISOString()}={}){return{schemaVersion:SCHEMA_VERSION,id:randomUUID(),name:text(name)||"Untitled board",createdAt,image,annotations:[]};}
export function validDimensions(width,height){return Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&width*height<=MAX_IMAGE_PIXELS;}
export function allowedImageDataUrl(dataUrl){
  if(dataUrl===demoBoardDataUrl)return true;
  if(typeof dataUrl!=="string"||dataUrl.length>Math.ceil(MAX_IMAGE_BYTES/3)*4+64)return false;
  return /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl);
}
export function normalizeRect({x,y,width,height},imageWidth,imageHeight){
  if(!validDimensions(imageWidth,imageHeight))throw new Error("Image dimensions are invalid.");
  const values={x:number(x)/imageWidth,y:number(y)/imageHeight,width:number(width)/imageWidth,height:number(height)/imageHeight};
  for(const [field,value] of Object.entries(values))if(!Number.isFinite(value)||value<0||value>1)throw new Error(`Annotation ${field} must be within the image.`);
  if(values.width===0||values.height===0||values.x+values.width>1||values.y+values.height>1)throw new Error("Annotation region must remain inside the image.");
  return values;
}
export function scaleRect(rect,imageWidth,imageHeight){return{x:rect.x*imageWidth,y:rect.y*imageHeight,width:rect.width*imageWidth,height:rect.height*imageHeight};}
export function validateAnnotation(input){
  const reference=text(input.reference).toUpperCase(),type=text(input.type),confidence=number(input.confidence);
  if(!reference)throw new Error("Reference designator is required.");
  if(!TYPES.includes(type))throw new Error("Component type is invalid.");
  if(!Number.isFinite(confidence)||confidence<0||confidence>100)throw new Error("Confidence must be between 0 and 100.");
  const raw=input.rect??{},rect=Object.fromEntries(["x","y","width","height"].map(key=>[key,number(raw[key])]));
  if(Object.values(rect).some(value=>!Number.isFinite(value)||value<0||value>1))throw new Error("Annotation coordinates must be normalized values from 0 to 1.");
  if(rect.width===0||rect.height===0||rect.x+rect.width>1||rect.y+rect.height>1)throw new Error("Annotation region is invalid.");
  return{id:text(input.id)||randomUUID(),reference,type,label:text(input.label)||null,notes:text(input.notes)||null,confidence,rect};
}
export function addAnnotation(project,input){
  const annotation=validateAnnotation(input);
  if(project.annotations.some(item=>item.reference===annotation.reference||item.id===annotation.id))throw new Error("Reference designator or annotation ID already exists.");
  return{...project,annotations:[...project.annotations,annotation]};
}
export function validateProject(value){
  if(!value||value.schemaVersion!==SCHEMA_VERSION)throw new Error(`Unsupported project schema; expected ${SCHEMA_VERSION}.`);
  const image=value.image??null;
  if(image!==null&&(!validDimensions(image.width,image.height)||!allowedImageDataUrl(image.dataUrl)))throw new Error("Project image must be a bounded, local raster data URL or the exact bundled demo.");
  if(!Array.isArray(value.annotations)||value.annotations.length>5000||(!image&&value.annotations.length))throw new Error("Invalid annotation list.");
  let project=createProject({name:value.name,image,createdAt:value.createdAt});
  project={...project,id:text(value.id)||project.id,annotations:value.annotations.map(validateAnnotation)};
  if(new Set(project.annotations.map(a=>a.reference)).size!==project.annotations.length||new Set(project.annotations.map(a=>a.id)).size!==project.annotations.length)throw new Error("Reference designators and annotation IDs must be unique.");
  return project;
}
// Trusted shared validator source for the standalone local browser report.
export function browserValidationSource(){
  return [
    `const SCHEMA_VERSION=${SCHEMA_VERSION},TYPES=${JSON.stringify(TYPES)},MAX_IMAGE_BYTES=${MAX_IMAGE_BYTES},MAX_IMAGE_PIXELS=${MAX_IMAGE_PIXELS},MAX_PROJECT_BYTES=${MAX_PROJECT_BYTES},demoBoardDataUrl=${JSON.stringify(demoBoardDataUrl)};`,
    "const randomUUID=()=>crypto.randomUUID();",
    `const text=${text.toString()},number=${number.toString()};`,
    ...[createProject,validDimensions,allowedImageDataUrl,normalizeRect,validateAnnotation,addAnnotation,validateProject].map(fn=>fn.toString())
  ].join("\n");
}
