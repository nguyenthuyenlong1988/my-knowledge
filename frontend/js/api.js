const API_BASE_URL = '../backend/api';

/**
 * Gửi request tới Backend PHP REST API bằng jQuery $.ajax().
 *
 * @param {string} endpoint Đường dẫn endpoint (vd: 'posts.php' hoặc 'auth.php?action=login')
 * @param {string} method   HTTP method ('GET', 'POST', 'PUT', 'DELETE')
 * @param {Object|null} data Dữ liệu gửi kèm (object sẽ được JSON.stringify với POST/PUT)
 * @returns {Promise<Object>}
 */
function apiRequest(endpoint, method = 'GET', data = null) {
    const cleanEndpoint = String(endpoint).replace(/^\/+/, '');
    const upperMethod = String(method).toUpperCase();

    const ajaxOptions = {
        url: `${API_BASE_URL}/${cleanEndpoint}`,
        method: upperMethod,
        contentType: 'application/json; charset=utf-8',
        dataType: 'json',
        xhrFields: {
            withCredentials: true,
        },
    };

    if (data !== null) {
        if (upperMethod === 'GET' || upperMethod === 'DELETE') {
            ajaxOptions.data = data;
        } else {
            ajaxOptions.data = JSON.stringify(data);
        }
    }

    return new Promise((resolve, reject) => {
        $.ajax(ajaxOptions)
            .done((response) => {
                resolve(response);
            })
            .fail((xhr) => {
                const serverResponse = xhr.responseJSON || null;
                const message =
                    (serverResponse && serverResponse.message) ||
                    `Lỗi kết nối máy chủ (HTTP ${xhr.status})`;

                const error = new Error(message);
                error.status = xhr.status;
                error.response = serverResponse;
                reject(error);
            });
    });
}

/**
 * Escape các ký tự đặc biệt HTML để chống tấn công XSS.
 *
 * @param {*} text Chuỗi đầu vào
 * @returns {string} Chuỗi đã được escape an toàn
 */
function escapeHtml(text) {
    if (text === null || text === undefined) {
        return '';
    }

    const htmlEscapeMap = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;',
    };

    return String(text).replace(/[&<>"']/g, (char) => htmlEscapeMap[char]);
}

/**
 * Tải file ảnh lên Backend bằng FormData qua jQuery $.ajax().
 *
 * @param {File} file File ảnh cần tải lên
 * @returns {Promise<Object>}
 */
function uploadImage(file) {
    const formData = new FormData();
    formData.append('image', file);

    return new Promise((resolve, reject) => {
        $.ajax({
            url: `${API_BASE_URL}/upload.php`,
            method: 'POST',
            data: formData,
            dataType: 'json',
            processData: false,
            contentType: false,
            xhrFields: {
                withCredentials: true,
            },
        })
            .done((response) => {
                resolve(response);
            })
            .fail((xhr) => {
                const serverResponse = xhr.responseJSON || null;
                const message =
                    (serverResponse && serverResponse.message) ||
                    `Lỗi tải ảnh lên máy chủ (HTTP ${xhr.status})`;

                const error = new Error(message);
                error.status = xhr.status;
                error.response = serverResponse;
                reject(error);
            });
    });
}
