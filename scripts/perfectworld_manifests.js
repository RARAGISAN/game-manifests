const {writeFileSync, readFileSync, mkdirSync, mkdtempSync, rmSync, existsSync} = require('fs');
const {execFileSync} = require('child_process');
const {createHash} = require('crypto');
const {tmpdir} = require('os');

// Perfect World ships its launcher as individually zipped files listed in AllFiles.xml. Game itself (70+ GB) is installed and updated by that
// launcher, its file list is encrypted and login goes through the launcher anyway so we only ever install the launcher.
let LAUNCHER_INFO = "https://ntecdn1.perfectworld.com/hd/publish_PC/launcher/Version.ini";
let NTE_SITE = "https://nte.perfectworld.com";

// Folder name matters, launcher keeps the game in "../Client" relative to itself
let ntedir = "NTEGlobal";
let nterunner = "11.0-20-proton-dw";
let ntepath = `${__dirname}/generated/nte_global.json`;

// Launcher background only exists inside of a zip on the CDN so it is unpacked into this repository
let nteimages = "images/nte_global";
let imagesurl = "https://raw.githubusercontent.com/RARAGISAN/game-manifests/main";

function xmlUnescape(s) {return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&");}

async function fetchText(url) {
    let rsp = await fetch(url);
    if (rsp.status !== 200) throw new Error(`${url} returned ${rsp.status}`);
    return await rsp.text();
}

async function queryLauncherFiles() {
    let ini = await fetchText(LAUNCHER_INFO);
    let listurl = ini.match(/^FileListURL=(\S+)/m)[1];
    let base = listurl.slice(0, listurl.lastIndexOf("/"));
    let xml = await fetchText(listurl);

    let files = [...xml.matchAll(/<File\s([^>]*?)\/>/g)].map(m => {
        let a = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(e => [e[1], xmlUnescape(e[2])]));
        if (!a.Path || !a.ZipChecksum || !a.ZipSize || !a.Size) throw new Error(`Unexpected file entry: ${m[0]}`);
        return {
            file_url: `${base}${a.Path.split("/").map(encodeURIComponent).join("/")}.zip`,
            compressed_size: a.ZipSize,
            decompressed_size: a.Size,
            file_hash: a.ZipChecksum.toLowerCase(),
            file_path: `${ntedir}${a.Path}`,
            region_code: ""
        };
    });
    if (!files.some(f => f.file_path === `${ntedir}/NTEGlobalGame.exe`)) throw new Error("NTEGlobalGame.exe is missing from the launcher file list");
    return {listurl, files};
}

async function fetchZippedFile(file) {
    let rsp = await fetch(file.file_url);
    if (rsp.status !== 200) throw new Error(`${file.file_url} returned ${rsp.status}`);
    let zip = Buffer.from(await rsp.arrayBuffer());
    if (createHash("md5").update(zip).digest("hex") !== file.file_hash) throw new Error(`${file.file_url} does not match its checksum`);
    let dir = mkdtempSync(`${tmpdir()}/nte-`);
    try {
        writeFileSync(`${dir}/file.zip`, zip);
        return execFileSync("unzip", ["-p", `${dir}/file.zip`], {maxBuffer: 64 * 1024 * 1024});
    } finally {rmSync(dir, {recursive: true});}
}

// Returns the still image the official launcher currently shows, named after its hash so TwintailLauncher notices when it changes
async function queryBackground(files) {
    let cfgfile = files.find(f => f.file_path.endsWith("/bgimgs/config.json"));
    if (!cfgfile) throw new Error("bgimgs/config.json is missing from the launcher file list");
    let cfg = JSON.parse((await fetchZippedFile(cfgfile)).toString("utf8"));
    let name = cfg.noVideoBg || cfg.imgs[0].file;
    let ext = name.match(/\.(png|jpg|jpeg|webp)$/i)[1].toLowerCase();
    let bgfile = files.find(f => f.file_path === cfgfile.file_path.replace("config.json", name));
    if (!bgfile) throw new Error(`${name} is missing from the launcher file list`);

    let image = `${nteimages}/${bgfile.file_hash.slice(0, 12)}.${ext}`;
    let imagepath = `${__dirname}/../${image}`;
    if (!existsSync(imagepath)) {
        let data = await fetchZippedFile(bgfile);
        mkdirSync(`${__dirname}/../${nteimages}`, {recursive: true});
        writeFileSync(imagepath, data);
    }
    return `${imagesurl}/${image}`;
}

async function generateManifest() {
    let {listurl, files} = await queryLauncherFiles();
    let background;
    try {background = await queryBackground(files);} catch (e) {
        // Download links matter more than the image, keep the previous one
        console.error(`Keeping the previous background: ${e.message}`);
        background = JSON.parse(readFileSync(ntepath, "utf8")).assets.game_background;
    }
    let assetcfg = {game_icon: `${NTE_SITE}/favicon.ico`, game_background: background, game_live_background: ""};

    // Launcher updates itself and the game, version is constant so TwintailLauncher never offers an update of its own.
    return {
        version: 1,
        display_name: "Neverness to Everness (Global)",
        biz: "nte_global",
        latest_version: "launcher",
        game_versions: [{
            metadata: {versioned_name: "Neverness to Everness (Global)", version: "launcher", download_mode: "DOWNLOAD_MODE_MULTIFILE", game_hash: "",
                index_file: listurl,
                res_list_url: "",
                diff_list_url: {game: "", en_us: "", zh_cn: "", ja_jp: "", ko_kr: ""}
            },
            assets: assetcfg,
            game: {full: files, diff: []},
            audio: {full: [], diff: []}
        }],
        paths: {audio_pkg_res_dir: "", exe_filename: `${ntedir}/NTEGlobalGame.exe`, installation_dir: "", screenshot_dir: "", screenshot_dir_relative_to: "game_dir"},
        assets: assetcfg,
        telemetry_hosts: [],
        extra: {
            fps_unlock_options: ["120"],
            graphics_api_options: {default: "", options: [{value: "", name: ""}]},
            switches: {fps_unlocker: false, jadeite: false, xxmi: false, graphics_api: false},
            compat_overrides: {
                install_to_prefix: false,
                disable_protonfixes: true,
                protonfixes_id: "",
                protonfixes_store: "",
                stub_wintrust: false,
                block_first_req: false,
                proton_compat_config: ["noxalia"],
                override_runner: {
                    linux: {enabled: true, runner_version: nterunner},
                    macos: {enabled: false, runner_version: ""}
                },
                min_runner_versions: [nterunner],
                winetricks_verbs: []
            },
            steam_import_config: {enabled: false, steam_appid_txt: "", steam_api_dll: ""},
            preload: {}
        }
    };
}

generateManifest().then(r => writeFileSync(ntepath, JSON.stringify(r, null, 2), {encoding: "utf8"}));
