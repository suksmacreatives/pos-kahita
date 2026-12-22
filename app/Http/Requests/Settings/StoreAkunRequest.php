<?php

namespace App\Http\Requests\Settings;

use Illuminate\Foundation\Http\FormRequest;

class StoreAkunRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'password' => 'required|string|min:6',
            'telp' => 'nullable|string|max:20',
            'role' => 'required|in:admin,cashier,gudang',
            'outlet_id' => 'nullable|exists:outlets,id',
            'status' => 'required|in:aktif,nonaktif',
            'foto_color' => 'nullable|string|max:9',
        ];
    }
}
