// 按相同的行对齐。相邻改写逐条处理，增删段落按组处理，避免错位。
export function compareLines(original,revised){
  const left=original.split('\n'),right=revised.split('\n')
  const chunks=[]
  function add(before,after){
    const changed=before.join('\n')!==after.join('\n') || before.length!==after.length
    const numbers=s=>s.join('\n').match(/\d+(?:\.\d+)?%?/g)?.join(',')||''
    chunks.push({before,after,changed,accept:changed,numbersChanged:changed && numbers(before)!==numbers(after)})
  }
  // 极端多行的粘贴内容退化为整段对照，限制内存占用。
  if(left.length*right.length>500000 || left.length+right.length>800){
    add(left,right)
    return chunks
  }
  const table=Array.from({length:left.length+1},()=>new Uint16Array(right.length+1))
  for(let i=left.length-1;i>=0;i--){
    for(let j=right.length-1;j>=0;j--){
      table[i][j]=left[i]===right[j]?1+table[i+1][j+1]:Math.max(table[i+1][j],table[i][j+1])
    }
  }
  let i=0,j=0
  while(i<left.length || j<right.length){
    if(left[i]===right[j]){
      add([left[i++]],[right[j++]])
      continue
    }
    const a=i,b=j
    while((i<left.length || j<right.length) && left[i]!==right[j]){
      if(j===right.length || (i<left.length && table[i+1][j]>=table[i][j+1])) i++
      else j++
    }
    if(i-a===j-b){
      for(let n=0;n<i-a;n++) add([left[a+n]],[right[b+n]])
    }else add(left.slice(a,i),right.slice(b,j))
  }
  return chunks
}

export function mergeChanges(chunks){
  return chunks.flatMap(c=>c.accept?c.after:c.before).join('\n')
}
