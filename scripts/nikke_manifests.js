const {writeFileSync} = require('fs');
const {createHash} = require('crypto');

// NIKKE has no list of files we could download, its official installer fetches the official launcher which then installs and updates the game.
// We only ever download that installer. It puts everything in C:\NIKKE, so exe_filename is relative to drive C: of the prefix.
let INSTALLER = "https://nikke-en.com/nikkeminiloader.exe";
let nikkerunner = "11.0-20-proton-dw";
let nikkepath = `${__dirname}/generated/nikke_global.json`;
// Artwork from the official website and installer, neither offers a landscape image without text or cut corners
let images = "https://raw.githubusercontent.com/RARAGISAN/game-manifests/main/images/nikke_global";

async function queryInstaller() {
    let rsp = await fetch(INSTALLER);
    if (rsp.status !== 200) throw new Error(`${INSTALLER} returned ${rsp.status}`);
    let data = Buffer.from(await rsp.arrayBuffer());
    if (data.length < 1024 * 1024 || data.toString("latin1", 0, 2) !== "MZ") throw new Error("Official installer is not a Windows program");
    return {size: `${data.length}`, hash: createHash("md5").update(data).digest("hex")};
}

async function generateManifest() {
    let installer = await queryInstaller();
    let assetcfg = {game_icon: `${images}/icon.png`, game_background: `${images}/background.jpg`, game_cover: `${images}/cover.jpg`, game_live_background: ""};

    // Launcher updates itself and the game, version is constant so MyGachaLauncher never offers an update of its own.
    return {
        version: 1,
        display_name: "GODDESS OF VICTORY: NIKKE (Global)",
        biz: "nikke_global",
        latest_version: "launcher",
        game_versions: [{
            metadata: {versioned_name: "GODDESS OF VICTORY: NIKKE (Global)", version: "launcher", download_mode: "DOWNLOAD_MODE_MULTIFILE", game_hash: "",
                index_file: "",
                res_list_url: "",
                diff_list_url: {game: "", en_us: "", zh_cn: "", ja_jp: "", ko_kr: ""}
            },
            assets: assetcfg,
            game: {
                full: [{file_url: INSTALLER, compressed_size: installer.size, decompressed_size: installer.size, file_hash: installer.hash, file_path: "installer/nikkeminiloader.exe", region_code: ""}],
                diff: []
            },
            audio: {full: [], diff: []}
        }],
        paths: {audio_pkg_res_dir: "", installer_filename: "installer/nikkeminiloader.exe", exe_filename: "NIKKE/Launcher/nikke_launcher.exe", installation_dir: "", screenshot_dir: "", screenshot_dir_relative_to: "game_dir"},
        assets: assetcfg,
        telemetry_hosts: [],
        extra: {
            fps_unlock_options: [],
            graphics_api_options: {default: "", options: [{value: "", name: ""}]},
            switches: {fps_unlocker: false, jadeite: false, xxmi: false, graphics_api: false},
            compat_overrides: {
                install_to_prefix: false,
                // DW-Proton ships a fix for this game: launcher locks downloads when it sees Steam and videos break with NVAPI
                disable_protonfixes: false,
                protonfixes_id: "umu-nikke",
                protonfixes_store: "none",
                stub_wintrust: false,
                block_first_req: false,
                proton_compat_config: ["noxalia"],
                override_runner: {
                    linux: {enabled: true, runner_version: nikkerunner},
                    macos: {enabled: false, runner_version: ""}
                },
                min_runner_versions: [nikkerunner],
                winetricks_verbs: []
            },
            steam_import_config: {enabled: false, steam_appid_txt: "", steam_api_dll: ""},
            preload: {}
        }
    };
}

generateManifest().then(r => writeFileSync(nikkepath, JSON.stringify(r, null, 2), {encoding: "utf8"}));
