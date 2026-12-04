# The environment lives in ~/.config/environment.d, the one source for every login. A fish login (TTY, ssh) imports
# it here; sh resolves systemd's quoting, and only the keys defined there are taken.
set -l env_gen /usr/lib/systemd/user-environment-generators/30-systemd-environment-d-generator
set -l env_keys ($env_gen | string replace -r '=.*' '')
for kv in (sh -c "set -a; eval \"\$($env_gen)\"; exec env -0" | string split0)
    set -l pair (string split -m1 = -- $kv)
    contains -- $pair[1] $env_keys; and set -gx $pair[1] $pair[2]
end

set -U fish_greeting

fish_vi_key_bindings insert

function _reload_theme --on-signal USR1
    source ~/.config/fish/conf.d/fish_frozen_theme.fish
    commandline -f repaint
end

# fzf_key_bindings

fish_add_path ~/.local/bin
fish_add_path ~/.local/share/npm/bin

starship init fish | source

zoxide init fish | source

mise activate fish | source


# abbr
abbr adb 'HOME="$XDG_DATA_HOME"/android adb'
abbr nvidia-settings 'nvidia-settings --config="$XDG_CONFIG_HOME"/nvidia/settings'
abbr icat 'kitty +kitten icat'
abbr mirror 'sudo rate-mirrors --allow-root --entry-country AT --save /etc/pacman.d/mirrorlist arch'
abbr mirror-blackarch 'sudo rate-mirrors --allow-root --entry-country AT --save /etc/pacman.d/blackarch-mirrorlist blackarch'
abbr ls 'eza --icons --all --group-directories-first --color always --sort oldest'
abbr ll 'eza --icons --all --group-directories-first --color always --long --sort oldest'
abbr llh 'eza --icons --all --group-directories-first --color always --long --sort newest | head -10'
abbr tree 'eza --icons --all --group-directories-first --color always --tree --ignore-glob ".git*" --git-ignore'
abbr ps procs
abbr fzf 'fzf -d "|" --cycle -i --reverse'
abbr zz 'z -'
abbr vim nvim
abbr v nvim
abbr bat 'bat -p --color always'
abbr yeet 'yay -Rns'
abbr reload 'source ~/.config/fish/config.fish'
abbr lg lazygit
abbr chx 'chmod +x'
abbr .. 'cd ..'
abbr ... 'cd ../..'
abbr .... 'cd ../../..'
abbr skf 'ssh-key'
abbr kit 'ghostty +new-window --working-directory=$PWD'
abbr cld 'rm -rf ./*'
abbr rmdirs 'fd -t d -0 | sort -z -r | xargs -0 rmdir --ignore-fail-on-non-empty'

# functions
function latest -d "Open latest modified file in nvim"
    set -l latest_file (eza --only-files --sort newest | head -1 | tr -d "'")
    if test -n "$latest_file"
        nvim "$latest_file"
    end
end

function nvim -d "Open nvim and handle arg path"
    set -l dir (pwd)
    if count $argv >/dev/null
        if test -d $argv[1]
            cd $argv[1]
            command nvim
            cd $dir
        else
            command nvim $argv
        end
    else
        command nvim
    end
end
 

function fdir -d "Jump to selected zoxide dir"
    set -l selected_dir (zoxide query -l | fzf --preview "eza -lah --color always --group-directories-first {}" --cycle -i -d "|" --exact --prompt "z into dir: ")
    if count $selected_dir >/dev/null
        z $selected_dir
        eza --icons --all --group-directories-first --color always
    end
end

function mcd -d "Creates and enters dir"
    mkdir -p -- $argv && z $argv
end

function rm-fzf -d "Delete multiple selected files"
    set -l selected_files (fzf-previewer -m --reverse --cycle -i -d "|" --prompt "Select files to delete: ")
    if count $selected_files >/dev/null
        echo $selected_files | xargs rm -v
    end
end

function ff -d "Search for files and open in nvim"
    set -l selected_files (fzf-previewer --cycle -i -d "|" --prompt "Open in nvim: ")
    if count $selected_files >/dev/null
        echo "$selected_files" | xargs nvim
    end
end

function fp -d "Search for git repos and jump to selected repo"
    set -l repo (fd --type d --hidden --no-ignore-vcs --base-directory ~ --strip-cwd-prefix --exclude .cache --exclude .gradle --exclude .local "^.git\$" -x echo {//} | fzf -d "|" --cycle -i --reverse)
    if count $repo >/dev/null
        z $repo
    end
end

function fpl -d "Search for git repos and open repo in lazygit"
    set -l dir (pwd)
    set -l repo (fd --type d --hidden --no-ignore-vcs --base-directory ~ --strip-cwd-prefix --exclude .cache --exclude .gradle --exclude .local "^.git\$" -x echo {//} | fzf -d "|" --cycle -i --reverse)
    if count $repo >/dev/null
        z $repo
        lazygit
        z $dir
    end
end

function cp-to-dot -d "copies the given item to ~/Projects/dotfiles"
    set -l selected_files (fzf-previewer -m --reverse --cycle -i -d "|" --prompt "Select files to cp to dotfiles repo: ")
    if count $selected_files >/dev/null
        set -l origin_files (echo $selected_files | xargs realpath --relative-to=$HOME)
        for file in $origin_files
            mkdir -p ~/Projects/dotfiles/(dirname $file)
            cp -pr ~/$file ~/Projects/dotfiles/$file
        end
    end
end

function copy-content -d "Send file content to clipboard"
    if count $argv >/dev/null
        cat $argv | wl-copy
    end
end

function music-upload -d "Upload music to fromml@frommhund.xyz"
    fd cover ~/Music -x rm &&
    rsync -vauP -e "ssh -p 2222" ~/Music/ fromml@frommhund.xyz:/home/fromml/music/
end

function music-download -d "Download music from fromml@frommhund.xyz"
    rsync -vaP -e "ssh -p 2222" fromml@frommhund.xyz:/home/fromml/music/ ~/Music/
end

function mfzf -d "Search and play song"
    set -l file (mpc listall | fzf -d "|" --cycle -i --reverse -1)
    if count $file >/dev/null
        set -l artist (echo "$file" | cut -d '/' -f1)
        set -l album (echo "$file" | cut -d '/' -f2)
        set -l title (echo "$file" | cut -d '/' -f3 | cut -d ' ' -f2-  | tr -d '.mp3' )

        mpc searchplay artist "$artist" album "$album" title "$title"
    end
end
