// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {existsSync,readFileSync} from 'node:fs';
import {Agent,request as httpsRequest} from 'node:https';
import {connect as tlsConnect} from 'node:tls';
import {isIP} from 'node:net';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

// Provisioned by the KF installer for a private gateway that uses an independently
// verified leaf certificate. No HTTP headers are written until its exact digest matches.
export function gatewayReader(exe,base) {
  const configPath = join(exe,'config','gateway-tls.json');
  if (!existsSync(configPath)) return (url,token,payload)=>{
    if (url.origin !== base.origin) throw Error('KF 网关地址已变化。');
    return fetch(url,{
    method:payload ? 'POST' : 'GET',body:payload && JSON.stringify(payload),
    headers:{Authorization:'Bearer '+token,...(payload && {'Content-Type':'application/json'})},
    redirect:'error',signal:AbortSignal.timeout(5000),
    });
  };
  const trust = JSON.parse(readFileSync(configPath,'utf8'));
  if (trust.origin !== base.origin || base.protocol !== 'https:' || !/^[a-f\d]{64}$/i.test(trust.fingerprint256)) {
    throw Error('KF 运行网关与预置证书指纹配置不一致。');
  }
  const agent = new Agent({keepAlive:true});
  agent.createConnection = (options,done)=>{
    const socket = tlsConnect({host:base.hostname,port:Number(base.port)||443,
      ...(isIP(base.hostname) ? {} : {servername:base.hostname}),rejectUnauthorized:false});
    const fail = error=>{ socket.destroy(); done(error); };
    socket.once('error',fail);
    socket.setTimeout(5000,()=>socket.destroy(Error('KF 网关证书核验超时。')));
    socket.once('secureConnect',()=>{
      socket.off('error',fail);
      const cert = socket.getPeerCertificate();
      if (!cert.raw || createHash('sha256').update(cert.raw).digest('hex') !== trust.fingerprint256.toLowerCase()) {
        return fail(Error('KF 网关证书指纹已变化。'));
      }
      socket.setTimeout(0);
      done(null,socket);
    });
  };
  return (url,token,payload)=>new Promise((resolve,reject)=>{
    if (url.origin !== base.origin) return reject(Error('KF 网关地址已变化。'));
    const req = httpsRequest(url,{agent,method:payload ? 'POST' : 'GET',
      headers:{Authorization:'Bearer '+token,...(payload && {'Content-Type':'application/json'})},signal:AbortSignal.timeout(5000)},res=>{
      const chunks=[];
      let size=0;
      res.on('data',chunk=>{
        size+=chunk.length;
        if (size>1048576) req.destroy(Error('KF 服务发现回包过大。'));
        else chunks.push(chunk);
      });
      res.once('error',reject);
      res.once('end',()=>resolve({ok:res.statusCode===200,status:res.statusCode,json:()=>JSON.parse(Buffer.concat(chunks).toString('utf8'))}));
    });
    req.once('error',reject);
    req.end(payload && JSON.stringify(payload));
  });
}

// end
