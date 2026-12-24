import assert from "node:assert/strict";import { mkdtemp,rm } from "node:fs/promises";import { tmpdir } from "node:os";import { join } from "node:path";import test from "node:test";import { addAnnotation,createProject,normalizeRect,scaleRect,validateProject } from "../src/model.mjs";import { demoProject } from "../src/demo.mjs";import { reportHtml,writeReport } from "../src/report.mjs";
test('serializes manual annotations in a versioned project',()=>{let project=createProject({image:{name:'board',width:100,height:50,dataUrl:'data:image/png;base64,AA=='}});project=addAnnotation(project,{reference:'R1',type:'resistor',confidence:80,rect:{x:.1,y:.2,width:.3,height:.4}});const parsed=validateProject(JSON.parse(JSON.stringify(project)));assert.equal(parsed.annotations[0].reference,'R1')});
test('normalizes and scales image coordinates consistently',()=>{const rect=normalizeRect({x:20,y:10,width:40,height:30},200,100);assert.deepEqual(rect,{x:.1,y:.1,width:.2,height:.3});assert.deepEqual(scaleRect(rect,200,100),{x:20,y:10,width:40,height:30})});
test('rejects malformed projects and invalid regions',()=>{assert.throws(()=>validateProject({schemaVersion:9,annotations:[]}),/Unsupported/);assert.throws(()=>normalizeRect({x:90,y:0,width:20,height:10},100,100),/inside/);assert.throws(()=>addAnnotation(createProject(),{reference:'',type:'other',confidence:101,rect:{x:0,y:0,width:.1,height:.1}}),/Reference/)});
test('exports an annotated demo project',async()=>{const root=await mkdtemp(join(tmpdir(),'pcb-')),outputs=await writeReport(demoProject,root);assert.match(outputs.html,/pcb-component-finder\.html/);assert.match(reportHtml(demoProject),/Load image/);assert.match(reportHtml(demoProject),/Export annotated PNG/);await rm(root,{recursive:true,force:true})});

import { Script, runInNewContext } from "node:vm";
import { validateAnnotation,browserValidationSource,allowedImageDataUrl,MAX_IMAGE_PIXELS } from "../src/model.mjs";
import { demoResponse } from "../src/render.mjs";
test("rejects nonlocal image URLs and untrusted SVG, permits exact bundled synthetic demo and bounded raster data",()=>{
  for(const invalid of ["https://example.invalid/board.png","file:///board.png","data:image/svg+xml,%3Csvg%3E","data:image/png,abc",null]){
    assert.equal(allowedImageDataUrl(invalid),false);
  }
  assert.equal(allowedImageDataUrl(demoProject.image.dataUrl),true);
  assert.equal(allowedImageDataUrl("data:image/png;base64,AA=="),true); // structural validation only; browser decoding is separate.
  const bad=structuredClone(demoProject);bad.image.width=MAX_IMAGE_PIXELS;bad.image.height=2;
  assert.throws(()=>validateProject(bad),/bounded/);
  bad.image={...demoProject.image,dataUrl:"https://example.invalid/board.png"};
  assert.throws(()=>validateProject(bad),/local raster/);
});
test("rejects blank or nonnumeric confidence, zero string dimensions and duplicate identities",()=>{
  const original=demoProject.annotations[0];
  for(const confidence of ["",null,false,[],{}]){
    assert.throws(()=>validateAnnotation({...original,confidence}),/Confidence/);
  }
  assert.throws(()=>validateAnnotation({...original,rect:{...original.rect,width:"0"}}),/region is invalid/);
  assert.throws(()=>normalizeRect({x:0,y:0,width:1,height:1},0,100),/dimensions/);
  const bad=structuredClone(demoProject);
  bad.annotations[1].reference=bad.annotations[0].reference.toLowerCase();
  assert.throws(()=>validateProject(bad),/unique/);
  bad.annotations[1].reference="C1";bad.annotations[1].id=bad.annotations[0].id;
  assert.throws(()=>validateProject(bad),/unique/);
});
test("browser imports share validator, decode before changing state, and render detail values as text",()=>{
  const validator=runInNewContext(browserValidationSource()+"\nvalidateProject",{crypto:{randomUUID:()=>"synthetic-id"}});
  assert.equal(validator(structuredClone(demoProject)).annotations.length,3);
  const invalid=structuredClone(demoProject);invalid.image.dataUrl="https://example.invalid/never-request";
  assert.throws(()=>validator(invalid),/local raster/);
  const html=reportHtml(demoProject),scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
  new Script(scripts[1][1]);
  assert.match(html,/decoded\.naturalWidth!==next.image.width/);
  assert.match(html,/detail\.replaceChildren\(list\)/);
  assert.doesNotMatch(html,/detail\.innerHTML/);
});
test("hosted route contains only bundled manual demo with upload and annotation inputs disabled",()=>{
  const page=demoResponse("GET","/");
  assert.equal(page.status,200);
  assert.equal(page.body,demoResponse("GET","/").body);
  assert.match(page.body,/const demoOnly=true/);
  assert.match(page.body,/getElementById\('image-upload'\)\.disabled=true/);
  assert.equal(JSON.parse(demoResponse("GET","/pcb-demo-project.json").body).id,"demo-pcb-project");
  assert.equal(demoResponse("GET","/private-board.json").status,404);
  assert.equal(demoResponse("POST","/").status,405);
});
