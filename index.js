#!/usr/bin/env node

var http = require('http'),
    request = require('request'),
    fs = require('fs'),
    domain = require('domain'),
    index = require('zlib').gzipSync(fs.readFileSync('index.html')),
    favicon = require('zlib').gzipSync(fs.readFileSync('favicon.ico')),
    crossdomainXML = require('zlib').gzipSync(fs.readFileSync('crossdomain.xml')),
    port = process.env.PORT || 1337,
    allowedOriginalHeaders = new RegExp('^' + require('./allowedOriginalHeaders.json').join('|'), 'i'),
    bannedUrls = new RegExp(require('./bannedUrls.json').join('|'), 'i'),
    requestOptions = {
        encoding: null,
        rejectUnauthorized: false,
        headers: {
            'accept-encoding': 'identity',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36'
        }
    };

var server = http.createServer(function (req, res) {
    var d = domain.create();

    d.on('error', function (e) {
        console.log('ERROR', e.stack);
        res.statusCode = 500;
        res.end('Error: ' + ((e instanceof TypeError) ? "make sure your URL is correct" : String(e)));
    });

    d.add(req);
    d.add(res);

    d.run(function () {
        handler(req, res);
    });

}).listen(port);

var handler = function handler(req, res) {
    switch (req.url) {

        case "/":
        case "/index.html":
            res.setHeader('content-type', 'text/html');
            res.setHeader('content-encoding', 'gzip');
            res.writeHead(200);
            res.write(index);
            res.end();
            break;

        case "/favicon.ico":
            res.setHeader('content-encoding', 'gzip');
            res.setHeader('content-type', 'image/x-icon');
            res.writeHead(200);
            res.write(favicon);
            res.end();
            break;

        case "/crossdomain.xml":
            res.setHeader('content-encoding', 'gzip');
            res.setHeader('content-type', 'application/xml');
            res.writeHead(200);
            res.write(crossdomainXML);
            res.end();
            break;

        default:
            if (bannedUrls.test(req.url)) {
                res.writeHead(403);
                res.end('FORBIDDEN');
            } else {
                try {
                    res.setTimeout(25000);

                    res.setHeader('Access-Control-Allow-Origin', '*');
                    res.setHeader('Access-Control-Allow-Credentials', false);
                    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
                    res.setHeader('Expires', new Date(Date.now() + 86400000).toUTCString());

                    // Fetch upstream URL
                    var r = request(req.url.slice(1), requestOptions);

                    // Capture final resolved URL after redirects
                    r.on('response', function (response) {
                        var finalUrl = response.request.uri.href;

                        if (finalUrl) {
                            res.setHeader('x-final-url', finalUrl);
                        }
                    });

                    // Filter upstream response headers
                    r.pipefilter = function (response, dest) {
                        for (var header in response.headers) {
                            if (!allowedOriginalHeaders.test(header)) {
                                dest.removeHeader(header);
                            }
                        }
                    };

                    // Stream upstream response to client
                    r.pipe(res);

                } catch (e) {
                    res.end('Error: ' + ((e instanceof TypeError) ? "make sure your URL is correct" : String(e)));
                }
            }
            break;
    }
};
