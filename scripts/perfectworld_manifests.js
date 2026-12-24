const {writeFileSync} = require('fs');

// Perfect World ships its launcher as individually zipped files listed in AllFiles.xml. Game itself (70+ GB) is installed and updated by that
// launcher, its file list is encrypted and login goes through the launcher anyway so we only ever install the launcher.
let LAUNCHER_INFO = "https://ntecdn1.perfectworld.com/hd/publish_PC/launcher/Version.ini";
let NTE_SITE = "https://nte.perfectworld.com";

// Folder name matters, launcher keeps the game in "../Client" relative to itself
let ntedir = "NTEGlobal";
let nterunner = "11.0-20-proton-dw";
let ntepath = `${__dirname}/generated/nte_global.json`;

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

async function generateManifest() {
    let {listurl, files} = await queryLauncherFiles();
    let assetcfg = {game_icon: `${NTE_SITE}/favicon.ico`, game_background: `${NTE_SITE}/en/images/main260402/slide5.jpg`, game_live_background: ""};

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
