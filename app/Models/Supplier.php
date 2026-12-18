<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Supplier extends Model
{
    protected $fillable = [
        'nama',
        'kota',
        'telepon',
        'alamat',
    ];

    public function setNamaAttribute($value)
    {
        $this->attributes['nama'] = Str::upper((string) $value);
    }

    public function purchaseOrders()
    {
        return $this->hasMany(PurchaseOrder::class);
    }

    public function supplierReturns()
    {
        return $this->hasMany(SupplierReturn::class);
    }
}
