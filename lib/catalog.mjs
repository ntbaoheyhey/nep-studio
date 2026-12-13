export const occasions={work:['Office','Công sở'],dinner:['Dinner','Hẹn tối'],event:['Celebration','Dự tiệc'],travel:['Summer trip','Du lịch hè'],weekend:['Weekend','Cuối tuần']}
export const labels={top:['Top','Áo'],bottom:['Bottom','Quần / váy'],outer:['Outerwear','Áo khoác'],chest:['Chest','Ngực'],waist:['Waist','Eo'],hips:['Hips','Mông'],length:['Length','Dài'],slim:['Slim','Ôm'],regular:['Regular','Vừa'],relaxed:['Relaxed','Rộng'],hot:['Warm weather','Trời nóng'],cool:['Cool weather','Trời lạnh']}
const brands=['Luma Row','Vân Atelier','Mộc Form']
const rows=[
['t1',0,'Ribbed knit tank','Áo dệt gân sát nách','Merlot','#62172a',390,2,'slim','Cotton knit','wdetu','hc','Merlot sleeveless high crew-neck ribbed knit pullover tank worn tucked in',52],
['t2',1,'Poplin shirt','Sơ mi poplin','Sky','#a6c1e4',465,2,'relaxed','Cotton','wdtu','hc','Sky blue collared long-sleeve button-up cotton shirt worn closed and tucked in',66],
['t3',2,'Everyday tee','Áo thun cơ bản','Bone','#ece4d8',245,1,'regular','Cotton','wtu','h','Ivory short-sleeve crew neck cotton pullover T-shirt worn tucked in',57],
['t4',1,'One-shoulder top','Áo lệch vai','Black','#242424',420,3,'slim','Jersey','deu','h','Black asymmetric neckline sleeveless one-shoulder draped pullover top',51],
['t5',2,'Soft knit sweater','Áo len mỏng','Sage','#899171',545,2,'regular','Merino','wdu','c','Sage green long-sleeve crew neck knit pullover sweater worn closed',58],
['t6',0,'Wrap blouse','Áo đắp chéo','Poppy','#bb2421',510,3,'regular','Viscose','detu','h','Red short-sleeve V-neck wrap blouse tied at waist worn closed',55],
['b1',1,'Pleated wide-leg trousers','Quần xếp ly ống rộng','Ivory','#e4d6be',650,2,'relaxed','Linen blend','wdetu','hc','Ivory high waist pleated wide leg tailored trousers worn full length',104],
['b2',2,'Column skirt','Chân váy suông','Navy','#18233e',480,3,'slim','Crepe','wde','hc','Navy blue high-waisted straight pencil skirt worn below the knee',76],
['b3',0,'Straight jeans','Quần jeans ống đứng','Denim','#8098b2',620,1,'regular','Denim','dtu','hc','Washed light blue straight leg jeans worn high at the natural waist',102],
['b4',0,'Tailored trousers','Quần âu ống đứng','Black','#222121',560,3,'regular','Twill','wdeu','hc','Black full-length tailored straight leg pants worn high on the waist',102],
['b5',1,'Satin midi skirt','Chân váy satin','Copper','#a75434',535,2,'regular','Satin','detu','h','Copper brown satin flared midi skirt worn at natural waist',80],
['b6',2,'Linen shorts','Quần short lanh','Olive','#676c44',345,1,'relaxed','Linen','tu','h','Olive green high rise pleated linen shorts worn above knee',42],
['o1',2,'Single-breasted blazer','Blazer một hàng khuy','Espresso','#503024',865,3,'regular','Wool blend','wde','c','Espresso brown long-sleeve notch lapel blazer worn open as outer layer',71],
['o2',0,'Cropped cardigan','Áo len khoác ngắn','Cream','#e9ddca',575,2,'relaxed','Cotton knit','wdetu','hc','Cream long-sleeve round neck knit cropped cardigan worn open as outer layer',47],
['o3',1,'Short trench','Áo măng tô ngắn','Sand','#c5af98',945,2,'relaxed','Gabardine','wdtu','c','Sand long-sleeve collared short trench jacket worn open as outer layer',63],
['o4',1,'Evening blazer','Blazer đen','Black','#292828',890,3,'regular','Wool','wde','c','Black long-sleeve notch lapel tailored blazer worn open as outer layer',73],
['o5',2,'Denim jacket','Áo khoác denim','Indigo','#263a54',695,1,'regular','Denim','dtu','c','Indigo collared long-sleeve denim jacket worn open as outer layer',57],
['o6',0,'Linen overshirt','Sơ mi khoác lanh','Sky','#a6c1e4',520,1,'relaxed','Linen','wtu','h','Pale blue striped long-sleeve collared linen overshirt worn open as outer layer',69]]
export const sizes=['XS','S','M','L','XL','XXL','3XL']
export const catalog=rows.map(([id,b,en,vi,color,hex,k,formality,fit,material,oc,season,title,len])=>{
 const category={t:'top',b:'bottom',o:'outer'}[id[0]]
 const chart=sizes.map((label,i)=>{
  const d=[0,3,-2][b]+i*6
  return {label,chest:[74+d,81+d],waist:[56+d,63+d],hips:[80+d,87+d],length:len+i-2}
 })
 return {id,brand:brands[b],category,en,vi,color,hex,price:k*1000,formality,fit,material,occasions:[...oc].map(s=>({w:'work',d:'dinner',e:'event',t:'travel',u:'weekend'})[s]),seasons:[...season].map(s=>s==='h'?'hot':'cool'),tags:[fit,['casual','minimal','formal'][formality-1],['Black','Cream','Bone','Ivory','Navy','Espresso','Sand'].includes(color)?'neutral':'accent'],unit:'cm',chart,title,image:'/img/'+id+'.jpg',thumb:'/img/'+id+'.webp',secondary:[],url:'/shop/'+id}
})
export const byId=Object.fromEntries(catalog.map(p=>[p.id,p]))
export const featured={a:['b1','t1'],b:['b1','t1','o1'],first:'work',second:'dinner'}

