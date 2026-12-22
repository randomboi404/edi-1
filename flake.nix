{
  description = "FastAPI backend";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
    in
    {
      devShells = forAllSystems (system:
        let
          pkgs = import nixpkgs {
            inherit system;
            config.allowUnfreePredicate = pkg: builtins.elem (nixpkgs.lib.getName pkg) [ "pycharm" ];
          };
        in
        {
          default = pkgs.mkShell {
            packages = [
              pkgs.python3
              pkgs.uv
              pkgs.pycharm
              pkgs.postgresql
            ];
          };
        });

      apps = forAllSystems (system:
        let
          pkgs = import nixpkgs {
            inherit system;
            config.allowUnfreePredicate = pkg: builtins.elem (nixpkgs.lib.getName pkg) [ "pycharm" ];
          };
        in
        {
          default = {
            type = "app";
            program = "${pkgs.writeShellScript "run-fastapi" ''
              exec ${pkgs.uv}/bin/uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000 "$@"
            ''}";
          };
        });
    };
}
