'use strict';
const fs=require('node:fs'),path=require('node:path');
const site=fs.existsSync(path.resolve(__dirname,'../explorer/core.js'))?path.resolve(__dirname,'../explorer'):path.resolve(__dirname,'../site');
const repositoryData=path.resolve(__dirname,'../data/x-model-2026-10-05');
const research=fs.existsSync(repositoryData)?repositoryData:path.resolve(__dirname,'../../../research/x-model-v01-2026-10-05');
module.exports={site,research,Core:require(path.join(site,'core.js'))};
