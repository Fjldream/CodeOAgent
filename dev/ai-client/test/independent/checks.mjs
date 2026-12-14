// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {expect}=createRequire(new URL('../../../../agent-app/package.json',import.meta.url))('@playwright/test');
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const current=(frame,label)=>expect(frame.locator('nav [aria-current=page]')).toHaveText(label);

export async function checkPage(frame,item,{first=false,full=true}={}) {
  const main=frame.locator('main');
  const records=main.locator('.record');
  const total=first ? item.value : item.after ?? item.value;
  const values=first ? item.values : item.afterValues || item.values;
  await expect(main.locator('h1')).toHaveText(item.title,{timeout:8500});
  await expect(main.locator('.metric-value')).toHaveText(String(total));
  await expect(main.locator('.summary .unit')).toHaveText(item.unit);
  await expect(main.locator('.metric-label')).toHaveText(item.metric);
  const rows=async()=>{
    const entries=await records.evaluateAll(nodes=>nodes.map(node=>{
      const text=css=>node.querySelector(css)?.innerText.trim();
      return [text('.name'),text('.value'),text('.unit')];
    }));
    assert.equal(entries.length,item.items.length);
    for (const [index,name] of item.items.entries()) {
      const row=entries.find(([label])=>label===name);
      assert.ok(row && row[1] && Number(row[1])===values[index] && row[2]===item.unit,
        name+' 读数或单位与需求不符。预期 '+values[index]+' '+item.unit+'，实际 '+JSON.stringify(row));
    }
  };
  if (item.kind!=='multi' || await records.count()) await rows();
  const observed={total,rows:values.length};
  if (!full) return observed;
  if (item.kind==='multi' || item.kind==='long') {
    observed.navigation=[];
    const targets=item.kind==='multi'?['详情']:item.items;
    for (const [index,target] of targets.entries()) {
      await current(frame,'首页');
      await button(frame.locator('nav'),target).click();
      await current(frame,target);
      if (item.kind==='multi') {
        await expect(main.locator('h1')).toContainText('详情');
        await rows();
      } else {
        await expect(main.locator('h1')).toHaveText(target);
        await expect(main.locator('.metric-value')).toHaveText(String(values[index]));
      }
      await button(main,'返回').click();
      await current(frame,'首页');
      await expect(main.locator('h1')).toHaveText(item.title);
      observed.navigation.push(target);
    }
  }
  if (item.kind==='image') {
    const card=main.locator('.summary');
    const bg=await card.evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(bg,'rgb('+item.accent.slice(1).match(/../g).map(hex=>parseInt(hex,16)).join(', ')+')');
    const a=await card.boundingBox(), b=await main.locator('.records').boundingBox();
    const direction=a.x+a.width<=b.x ? 'left' : b.x+b.width<=a.x ? 'right' : 'stack';
    assert.equal(direction,item.layout);
    Object.assign(observed,{bg,direction});
  }
  if (item.kind==='interaction') {
    const filter=main.getByLabel('关键词'), status=main.getByLabel('状态');
    await filter.fill(item.keyword);
    await expect(records.locator('.name')).toHaveText([item.items[0],item.items[2]]);
    await status.selectOption({label:'待核'});
    await expect(records.locator('.name')).toHaveText([item.items[2]]);
    await button(records,'详情').click();
    const dialog=frame.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(item.items[2]);
    await expect(dialog).toContainText(String(values[2]));
    await button(dialog,'关闭').click();
    await expect(dialog).toHaveCount(0);
    await expect(filter).toHaveValue(item.keyword);
    await expect(status).toHaveValue('待核');
    await expect(records.locator('.name')).toHaveText([item.items[2]]);
    await button(main,'重置').click();
    await expect(filter).toHaveValue('');
    await expect(status).toHaveValue('全部');
    await rows();
    observed.filter=[3,2,1,3];
  }
  if (item.kind==='alarm') {
    observed.beforeNames=await records.locator('.name').allInnerTexts();
    observed.beforeText=await main.innerText();
    const role=main.getByLabel('角色');
    await expect(role).toHaveValue('只读');
    for (const r of await records.all()) await expect(button(r,'确认')).toBeDisabled();
    await role.selectOption({label:'可确认'});
    await button(records.filter({hasText:item.items[1]}),'确认').click();
    for (const [index,name] of item.items.entries()) {
      await expect(records.filter({hasText:name}).locator('.state')).toHaveText(index===1?'已确认':'未确认');
    }
    await expect(button(records.filter({hasText:item.items[1]}),'确认')).toBeDisabled();
    await role.selectOption({label:'只读'});
    await expect(button(records.last(),'确认')).toBeDisabled();
    await rows();
    await expect(main.locator('.metric-value')).toHaveText(String(total));
    observed.acknowledged=item.items[1];
  }
  if (item.kind==='trend') {
    const canvas=main.locator('.trend canvas').first();
    await expect(canvas).toBeVisible();
    await expect(main.locator('.readings span')).toHaveText(['08:00','12:00','16:00'].map((time,i)=>
      [time,item.series[i],item.unit].join(' ')));
    await expect(main).toContainText(/模拟|演示|示例/);
    // Read the actual renderer pixels. Time labels alone cannot prove a curve was drawn.
    const shape=await canvas.evaluate(node=>{
      const w=node.width,h=node.height;
      const pixels=node.getContext('2d').getImageData(0,0,w,h).data;
      const points=[];
      for(let x=0;x<w;x++) {
        let sum=0,n=0;
        for(let y=0;y<h;y++) {
          const k=(y*w+x)*4;
          if (pixels[k+3]>165 && pixels[k+2]-pixels[k]>50) {sum+=y;n++;}
        }
        if (n) points.push([x,sum/n]);
      }
      if (points.length<w*0.4) return [];
      return [0,0.5,1].map(t=>Math.round(points[Math.round(t*(points.length-1))][1]));
    });
    assert.equal(shape.length,3,'没有检测到完整的折线');
    for (let i=1;i<3;i++) {
      const delta=shape[i-1]-shape[i];
      assert.equal(Math.abs(delta)<3?0:Math.sign(delta),Math.sign(item.series[i]-item.series[i-1]),
        '图上折线升降与给定数据不符 '+JSON.stringify(shape));
    }
    observed.shape=shape;
    observed.series=item.series;
  }
  return observed;
}

export async function dimensions(frame,width) {
  const result=await frame.locator('main').evaluate(async main=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const root=document.documentElement;
    const outside=[...main.querySelectorAll('button,select,input,.metric-value,.record,.name,.summary,.unit,canvas')]
      .filter(el=>{
        const r=el.getBoundingClientRect();
        return !r.width || r.left < -1 || r.right>root.clientWidth+1 || (el.clientWidth && el.scrollWidth>el.clientWidth+2);
      }).map(el=>el.className || el.nodeName);
    const chart=main.querySelector('canvas');
    return {width:innerWidth,overflow:root.scrollWidth-root.clientWidth,outside,
      ...(chart && {chart:[chart.clientWidth,chart.clientHeight],container:main.querySelector('.trend').clientWidth})};
  });
  assert.equal(result.width,width);
  assert.ok(result.overflow<=1 && !result.outside.length,JSON.stringify(result));
  if (result.chart) assert.ok(result.chart[0]>50 && result.chart[1]>50 &&
    Math.abs(result.chart[0]-result.container)<3,JSON.stringify(result));
  return result;
}

// A synthetic customer layout fixture. Upload the PNG through the user-facing file input.
export async function reference(context,item) {
  const art=await context.newPage();
  try {
    await art.setViewportSize({width:1040,height:460});
    await art.setContent('<body style="background:#e8eef6;padding:40px;font:22px sans-serif;color:#1a3154"><h1></h1><div style="display:flex;gap:16px"><section style="width:35%;border-radius:14px;color:white;padding:40px"></section><article style="flex:auto;background:white;border-radius:14px;padding:24px"></article></div></body>');
    await art.evaluate(data=>{
      const box=document.querySelector('section');
      document.querySelector('h1').textContent=data.title;
      box.style.order=data.layout==='left' ? -1 : 1;
      box.style.background=data.accent;
      box.textContent=data.metric;
      const strong=box.appendChild(document.createElement('h2'));
      strong.textContent=data.value+' '+data.unit;
      for(const [i,label] of data.items.entries())
        document.querySelector('article').appendChild(document.createElement('p')).textContent=label+'　'+data.values[i]+' '+data.unit;
    },item);
    return await art.screenshot();
  } finally {await art.close();}
}
// end
