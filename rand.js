// カスタマイズのポイント
// ランダム文字列の長さ: generateSecureRandomString(8) の 8 を変更すれば、生成するランダム文字列の長さを調整可能。
// 対象フィールド: rand 以外のフィールドコードを使う場合、クエリ内の 'rand' および record.rand.value 等の 'rand' を対応するフィールドコードに変更。
// ボタンの位置: ヘッダーメニュー以外に配置したい場合、kintone.app.getHeaderSpaceElement()（ヘッダー上部）などを使用。
// 対象範囲: 現在表示している一覧の絞り込み条件を無視して「アプリ全体」を対象にしたい場合は、baseCondition を使っている部分を削除。

(function() {
    "use strict";

    // 暗号学的に安全なランダム文字列生成関数（$がパスワードとして使えないため除外）
    function generateSecureRandomString(length) {
        const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#%^&*';
        const array = new Uint8Array(length);
        crypto.getRandomValues(array);
        let result = '';
        for (let i = 0; i < length; i++) {
            result += characters[array[i] % characters.length];
        }
        return result;
    }

    // 一覧画面表示イベント
    kintone.events.on('app.record.index.show', function(event) {
        // 既にボタンが存在する場合は追加しない
        if (document.getElementById('generate_rand_button')) {
            return event;
        }

        // ボタンを作成
        const button = document.createElement('button');
        button.id = 'generate_rand_button';
        button.textContent = 'ランダム文字列生成';
        button.style.marginLeft = '10px';

        // ボタンクリック時の処理
        button.onclick = async function() {
            // 確認ダイアログ
            if (!confirm('未入力のランダム文字列フィールドにランダム文字列を生成して登録します。よろしいですか？')) {
                return;
            }

            const originalText = button.textContent;
            button.disabled = true; // 二重クリック防止
            button.textContent = '生成中...';

            const appId = kintone.app.getId();
            const baseCondition = kintone.app.getQueryCondition();
            let lastId = 0;
            let totalUpdated = 0;

            try {
                while (true) {
                    // 現在の一覧の絞り込み条件を引き継ぎつつ、randが空のレコードを100件ずつ取得
                    let query = `rand = "" and $id > ${lastId}`;
                    if (baseCondition) {
                        query = `(${baseCondition}) and ${query}`;
                    }
                    query += ' order by $id asc limit 100';

                    const getResp = await kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
                        app: appId,
                        query: query,
                        fields: ['$id', 'rand']
                    });

                    const records = getResp.records;
                    if (records.length === 0) {
                        break;
                    }

                    // 更新用データを作成
                    const updates = records.map(function(record) {
                        lastId = Math.max(lastId, Number(record.$id.value));
                        return {
                            id: record.$id.value,
                            record: {
                                rand: { value: generateSecureRandomString(8) }
                            }
                        };
                    });

                    // REST APIで一括更新（100件ずつ）
                    await kintone.api(kintone.api.url('/k/v1/records', true), 'PUT', {
                        app: appId,
                        records: updates
                    });

                    totalUpdated += updates.length;
                    button.textContent = `生成中... (${totalUpdated}件完了)`;
                }

                if (totalUpdated === 0) {
                    alert('未入力のランダム文字列フィールドが見つかりませんでした。');
                } else {
                    alert(`${totalUpdated}件のランダム文字列を生成・登録しました。一覧を更新します。`);
                    location.reload(); // 一覧画面をリロード
                }
            } catch (err) {
                alert('エラーが発生しました: ' + (err.message || JSON.stringify(err)));
            } finally {
                button.disabled = false;
                button.textContent = originalText;
            }
        };

        // ボタンをヘッダーメニューに追加
        const headerMenu = kintone.app.getHeaderMenuSpaceElement();
        headerMenu.appendChild(button);

        return event;
    });
})();
